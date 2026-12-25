"""A measurement, not a test (UD647, the user 2026-12-25: "Usulan 1 saja"): a page opened again in the shell with what it asked
last time sent with the click (after), and without it (before: the kept entry removed, so the shell and the server do what they
did before UD647: the document's hints, then the page's own reads). The same build, browser and data for both, so the
difference is the mechanism alone. Chrome adds 250 ms to every request (the servers are in `sfo`, the readers in Indonesia: an
estimate, not a measured line) and caps the download at 20 Mbit/s. A local edge-bff with the suite's stand-ins for terminal-api
and the workers and made-up publications: the waits in a row are real, the size of the files is not.

README.md beside this file says how it is run: copied into apps/edge-bff/tests for the run (it uses that suite's fixtures) and
removed after it. PAGES: the pages' keys (default: those with a made-up publication here); RUNS: openings of each (the median,
the least and the most are printed); TABS=0 measures the shell without tabs (the live site); DEBUG=1 prints every request of the
first run."""
import json, os, statistics, time
import pytest
from app import main
from e2e_people import CHROMIUM, PINNED_ROOM, Live, browser_context, db
from example_docs import overview_files, sector_files, watchlist_files
from test_account_tabs_browser import enter
from test_examples import gz
from test_page_ahead_browser import SHOWN, new_tab

PAGES = os.environ.get('PAGES', 'sector overview watchlist alerts screener backtest').split()
RUNS = int(os.environ.get('RUNS', '5'))


def settle(page, t0, key, cap=12):
    """Seconds from t0 until the new tab's page last changed what it shows (rested 0.8 s)."""
    last, text, at = t0, None, None
    while time.time() - t0 < cap:
        try: got = page.evaluate(SHOWN)
        except Exception: got = None
        now = time.time()
        if got and f'/{key}-app/' in got['at']:
            if got['text'] != text: text, last, at = got['text'], now, got['at']
            elif now - last > 0.8 and len(text) > 20: return last - t0, at, len(text)
        page.wait_for_timeout(25)
    return None, at, len(text or '')


def test_measure(settings, store, monkeypatch):
    playwright = pytest.importorskip('playwright.sync_api')
    tabs = os.environ.get('TABS', '1') != '0'
    live = Live(settings, store, monkeypatch, multiuser=False, workspace_tabs=tabs)
    live.terminal.pages['sector'] = {n: gz(doc) for n, doc in sector_files().items()}
    live.terminal.pages['overview'] = {n: gz(doc) for n, doc in overview_files().items()}
    live.terminal.pages['watchlist'] = {n: gz(doc) for n, doc in watchlist_files().items()}
    for table in ('user_preferences', 'alert_events', 'alerts', 'alert_settings'):
        db(store, f'DELETE FROM edge_bff.{table}')
    out = {}
    try:
        with playwright.sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True)
            for key in PAGES:
                rows = {'before': [], 'after': []}
                for run in range(RUNS):
                    for mode in ('before', 'after'):
                        ctx = browser_context(browser); ctx.add_init_script(PINNED_ROOM); page = ctx.new_page()
                        page.goto(live.origin + '/login'); enter(page)
                        page.locator(f'.side-nav .nav-{key}').click()            # an earlier opening: the page keeps what it asked
                        settle(page, time.time(), key)
                        page.wait_for_timeout(900)
                        kept = page.evaluate("k => (JSON.parse(localStorage.getItem('ml.open.ask') || '{\"asks\":[]}').asks.find(a => a[0] === k) || [0, 0, []])[2]", f'@/{key}-app/')
                        if mode == 'before': page.evaluate("localStorage.removeItem('ml.open.ask')")
                        cdp = ctx.new_cdp_session(page)
                        cdp.send('Network.enable'); cdp.send('Network.emulateNetworkConditions', {'offline': False, 'latency': 250, 'downloadThroughput': 20e6 / 8, 'uploadThroughput': 5e6 / 8})
                        if tabs:
                            page.locator('.ws-add').click(); page.locator(f'.ws-ntp .ws-pgc[data-pick="{key}"]').wait_for()
                            press = f'.ws-ntp .ws-pgc[data-pick="{key}"]'
                        else:                                                    # leave the page, then open it again from the rail
                            page.locator('.side-nav .nav-monitor').click()
                            page.wait_for_function("!document.querySelector('.terminal-page iframe.terminal-frame')")
                            page.wait_for_timeout(900)           # the page left for has asked what it asks: this server has six lines
                            press = f'.side-nav .nav-{key}'
                        seen = []
                        page.on('request', lambda r: seen.append((round(time.time() - t0, 2), 'ask', r.method, r.url.replace(live.origin, '')[:70])))
                        page.on('response', lambda r: seen.append((round(time.time() - t0, 2), 'got', r.status, r.url.replace(live.origin, '')[:70])))
                        t0 = time.time(); page.evaluate("q => document.querySelector(q).click()", press)
                        took, at, n = settle(page, t0, key)
                        if os.environ.get('DEBUG') and run == 0: print('TRACE', key, mode, took, kept, *seen, sep='\n   ', flush=True)
                        rows[mode].append(took); out.setdefault(key, {})['kept'] = len(kept); out[key][mode + '_at'] = at
                        ctx.close()
                for mode, v in rows.items():
                    v = [x for x in v if x is not None]
                    out[key][mode] = [round(statistics.median(v), 2), round(min(v), 2), round(max(v), 2)] if v else None
                print('MEASURE', 'tabs' if tabs else 'no-tabs', key, json.dumps(out[key]), flush=True)
            browser.close()
    finally:
        live.close()
