"""A visitor's Terminal on the live site never shows data that is closed to it as if it were empty (the live checker
after the switch-on, ERRORS M515 F1), and since 3e (CONTRACT 8b, the Terminal's lock prompts, which replaced the F1
stopgap) each closed part says Locked in place and opens the lock box. /bundle answers broker, events and intraday as
{locked, capability} for the guest plan and cuts the price to its history window; the page (terminal/src/main.ts
lockedPage, historyNote; data/live.ts bundle) then keeps the Flow Timeline's head with the lock "Broker data" (its body
and filters out, Broker activity out), keeps the Events button with the lock mark, says Locked for the IHSG comparison
of Statistics (which it never asks for), says the history window on the chart, and a locked intraday timeframe opens
the lock box instead of "No 1H data is published". The test fails on "Rp 0", "No broker data", "No flow matches", an
event count or "is published". Needs EDGE_TEST_POSTGRES_URL, Playwright with EDGE_TEST_CHROMIUM and the built Terminal
page (cd apps/edge-bff/terminal && npm run build)."""
import dataclasses

import pytest

playwright = pytest.importorskip('playwright.sync_api')

from e2e_people import CHROMIUM, ROOT, Live, browser_context  # noqa: E402

MISLEADING = ('Rp 0', 'No broker data', 'No flow matches', 'is published', 'Dividend 0')


@pytest.fixture
def live_site(settings, store, monkeypatch):
    if not (ROOT / 'static' / 'terminal-app' / 'index.html').is_file():
        pytest.skip('the Terminal page is not built (cd apps/edge-bff/terminal && npm run build)')
    on = Live(dataclasses.replace(settings, site='live', guests_enabled=True, visitor_view=False, prelaunch_enabled=True, orc_url='',
                                  orc_key=''), store, monkeypatch)
    on.terminal.apply_header = True
    try:
        yield on
    finally:
        on.close()


def terminal_frame(page):
    page.wait_for_function("() => [...document.querySelectorAll('iframe')].some(f => f.contentDocument && "
                           "f.contentDocument.querySelector('#chart canvas'))", timeout=30000)
    return next(f for f in page.frames if f.url and '/terminal-app/' in f.url)


def visible_text(frame):
    return frame.evaluate("() => document.body.innerText")


def test_a_visitor_sees_no_closed_data_as_empty_and_reads_the_history_window(live_site):
    with playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=live_site.terminal.browser_args())
        try:
            page = browser_context(browser).new_page()
            page.goto(live_site.origin + '/terminal')
            frame = terminal_frame(page)
            frame.wait_for_timeout(1500)
            text = visible_text(frame)
            assert not [w for w in MISLEADING if w in text], text[:2000]
            assert frame.evaluate("() => document.body.classList.contains('locked-broker') "
                                  "&& document.body.classList.contains('locked-events')")
            # 3e: the Flow Timeline keeps its head with the lock; its body, filters and Broker activity are out
            assert frame.locator('.main-col > .bottom').first.is_visible()
            lock = frame.locator('#flowLock')
            assert lock.is_visible() and 'Broker data' in lock.inner_text() and 'Locked' in lock.inner_text()
            for sel in ('#flowBody', '#flowFilters', '.side.right'):
                assert not frame.locator(sel).first.is_visible(), sel
            # the history window has no line on the chart (the user 2026-12-27: "last 730 days tidak usah ada")
            assert frame.locator('.history-note').count() == 0 and 'days of history' not in frame.locator('body').inner_text()
            # the IHSG comparison of Statistics says Locked; IHSG was never asked for
            assert not [c for c in live_site.terminal.calls if 'IHSG' in c['body'] or '/IHSG' in c['path']]
            # each lock opens the shell's box (sign in, for a visitor), the broker's and the Events button's
            lock.click()
            dialog = page.get_by_role('dialog')
            dialog.wait_for(timeout=10000)
            assert 'Sign in to open Broker data' in dialog.inner_text(), dialog.inner_text()
            page.keyboard.press('Escape')                                   # the dialog closes on Escape
            page.get_by_role('dialog').wait_for(state='detached', timeout=10000)
            ev = frame.locator('#evBtn')
            assert ev.is_visible() and ev.locator('.ev-lock').count() == 1
            ev.click()
            dialog = page.get_by_role('dialog')
            dialog.wait_for(timeout=10000)
            assert 'Sign in to open Corporate actions' in dialog.inner_text(), dialog.inner_text()
            assert frame.locator('#evPop').count() == 0 or not frame.locator('#evPop').first.is_visible()
        finally:
            browser.close()


def test_the_lock_box_closes_on_escape_and_keeps_tab_while_the_focus_is_in_the_terminal_frame(live_site):
    """ERRORS M611 (UD208, the user 2026-12-14: "Selidiki"): the lock box opens in the shell while the click was in the
    Terminal's frame, and the focus moves into the box one frame later (DialogShell, requestAnimationFrame); measured,
    in 5 of 30 opens the focus was still in the frame when the box showed, and Escape typed there left it open (the test
    above then waited 10 s for it to close). The shell listens on every same-origin frame document (onAllDocuments): here
    the focus is put back into the frame on purpose, then Tab brings it into the box and Escape closes it."""
    with playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=live_site.terminal.browser_args())
        try:
            page = browser_context(browser).new_page()
            page.goto(live_site.origin + '/terminal')
            frame = terminal_frame(page)
            lock = frame.locator('#flowLock')
            lock.wait_for(timeout=15000)
            in_box = "() => !!document.activeElement?.closest?.('[role=dialog]')"
            for key in ('Tab', 'Escape'):
                lock.click()
                page.get_by_role('dialog').wait_for(timeout=10000)
                page.wait_for_function(in_box, timeout=5000)                 # the box took the focus
                frame.locator('#evBtn').focus()                              # back into the Terminal's frame
                assert not page.evaluate(in_box)
                page.keyboard.press(key)
                if key == 'Tab':
                    page.wait_for_function(in_box, timeout=5000)             # Tab in the frame: the focus is in the box
                    page.keyboard.press('Escape')
                page.get_by_role('dialog').wait_for(state='detached', timeout=5000)
        finally:
            browser.close()


def test_a_locked_intraday_timeframe_opens_the_lock_box_not_a_not_published_note(live_site):
    with playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=live_site.terminal.browser_args())
        try:
            page = browser_context(browser).new_page()
            page.goto(live_site.origin + '/terminal')
            frame = terminal_frame(page)
            frame.evaluate("() => localStorage.setItem('ml.tf', '1h')")      # the visitor chose 1H
            page.reload()
            frame = terminal_frame(page)
            dialog = page.get_by_role('dialog')
            dialog.wait_for(timeout=15000)                                 # the shell's lock box (sign in)
            assert 'Sign in' in dialog.inner_text()
            assert 'is published' not in visible_text(frame)
            assert frame.evaluate("() => localStorage.getItem('ml.tf')") == 'D'   # the next load is daily
        finally:
            browser.close()


def test_a_visitors_saved_asset_remembered_window_and_head_stay_locked(live_site):
    """The 3e checker (TL-1, TL-2, TL-3): an asset saved by an earlier visit for a ticker the visitor does not hold is
    never asked for and says Locked (its lock opens the box); a Broker summary window remembered from an earlier visit is
    not drawn (and stays remembered); a click on the locked Flow Timeline's head stores no height; on a narrow window the
    toolbar's Broker activity button keeps its place with the lock and opens the box."""
    with playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=live_site.terminal.browser_args())
        try:
            page = browser_context(browser).new_page()
            page.goto(live_site.origin + '/terminal')
            frame = terminal_frame(page)
            frame.evaluate("""() => { localStorage.setItem('ml.assets.v1', JSON.stringify([{ ticker:'BBRI', opts:{} }]));
                                      localStorage.setItem('ml.win.open', JSON.stringify(['bs'])); localStorage.removeItem('ml.flow.ratio') }""")
            page.reload()
            frame = terminal_frame(page)
            frame.wait_for_timeout(2000)
            assert not [c for c in live_site.terminal.calls if 'BBRI' in c['body'] or '/BBRI' in c['path']]
            row = frame.locator('.as-row').first
            assert 'Bank Rakyat Indonesia' in row.inner_text() and 'Locked' in row.inner_text(), row.inner_text()
            assert frame.locator('.fw').count() == 0 or not frame.locator('.fw').first.is_visible()
            assert frame.evaluate("() => localStorage.getItem('ml.win.open')") == '["bs"]'
            frame.locator('#flowHead .flow-title').click()
            assert frame.evaluate("() => localStorage.getItem('ml.flow.ratio')") is None
            row.locator('.as-lock').click()
            dialog = page.get_by_role('dialog')
            dialog.wait_for(timeout=10000)
            assert 'Sign in to open Bank Rakyat Indonesia' in dialog.inner_text(), dialog.inner_text()
            page.keyboard.press('Escape')
            page.get_by_role('dialog').wait_for(state='detached', timeout=10000)
            page.set_viewport_size({'width': 1000, 'height': 800})
            page.reload()
            frame = terminal_frame(page)
            drawer = frame.locator('#rpDrawerBtn')
            drawer.wait_for(timeout=10000)
            assert drawer.is_visible() and drawer.locator('.ev-lock').count() == 1
            drawer.click()
            dialog = page.get_by_role('dialog')
            dialog.wait_for(timeout=10000)
            assert 'Sign in to open Broker data' in dialog.inner_text(), dialog.inner_text()
        finally:
            browser.close()
