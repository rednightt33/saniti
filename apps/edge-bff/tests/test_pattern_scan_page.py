"""EXEC-CHART-PATTERNS F3 (the user's go 2026-12-17: "Gas both."): the Pattern Scan page (apps/edge-bff/pattern_scan ->
static/pattern_scan-app) and the shell's Pattern Scan tab, as tests/test_watchlist_page.py does for the Watchlist: the page's
route and policy (the Watchlist's: the Terminal's issuer logos), its stage (catalog/releases.json: at the lab stage the page
and its assets go to the beta's admin only, never to the live site), the tab at the end of the rail with its icon, words
and route, and in Chromium the tab opening its frame and the frame's edge-nav. Since EXEC-CHART-PATTERNS CP53 B (the user
2026-12-17: "membangun dukungan tab lab dulu") a lab tab's entry is the server's (catalog/lab_tabs.json, handed in the
session answer's lab_tabs to its holders; tests/test_lab_tabs.py), so while the tab is lab the public shell names it
nowhere and its address answers 404 to everyone but the admin on the beta. The page's own checks are its
vitest suite and tests/look/check.mjs; its API routes are the relay's (verification/pattern_scan/CONTRACT.md section 3).
Needs EDGE_TEST_POSTGRES_URL, as the others."""
import dataclasses
import os

import pytest
from fastapi.testclient import TestClient

from app import lab_tabs, main, releases
from app.main import create_app
from conftest import FakeOrc
from test_beta_live_site import live_of, sign_in_admin

ORIGIN = {'Origin': 'http://testserver'}
CHROMIUM = os.environ.get('EDGE_TEST_CHROMIUM', '/usr/bin/chromium')
LAB = releases.tab_stage('pattern_scan') == releases.LAB


def login(c):
    r = c.post('/api/v1/auth/sign-in', headers=ORIGIN, json={'login': 'owner', 'password': 'local-test-password'})
    assert r.status_code == 200, r.text
    return {**ORIGIN, 'X-CSRF-Token': r.json()['csrf_token']}


@pytest.fixture
def frame(monkeypatch, tmp_path):
    (tmp_path / 'assets').mkdir()
    (tmp_path / 'index.html').write_text('<!doctype html><title>Pattern Scan frame</title><button id="go">Open in Terminal</button>'
                                         '<script src="/pattern_scan-app/assets/probe-1.js"></script>')
    (tmp_path / 'assets' / 'probe-1.js').write_text(
        "document.getElementById('go').onclick = () => parent.postMessage({type: 'edge-nav', route: 'terminal'}, location.origin);"
        "document.body.dataset.ready = '1';")
    monkeypatch.setattr(main, 'PATTERN_SCAN_APP', tmp_path)
    return tmp_path


def test_the_page_its_policy_and_its_stage(settings, store, frame):
    with TestClient(create_app(settings, store, FakeOrc())) as c:
        assert c.get('/pattern_scan').status_code == (404 if LAB else 200)          # the shell's route (CP53 B: its holders')
        if LAB:                                                                     # a lab tab: the beta's admin only (3f)
            assert c.get('/pattern_scan-app/').status_code == 404
            assert c.get('/pattern_scan-app/assets/probe-1.js').status_code == 404
        login(c)
        assert c.get('/pattern_scan').status_code == 200
        if LAB:                                                                     # its rail entry, handed by the server
            assert 'pattern_scan' in [t['id'] for t in c.get('/api/v1/auth/session').json()['lab_tabs']]    # beside other lab tabs (screener2)
        page = c.get('/pattern_scan-app/')
        assert page.status_code == 200 and 'Pattern Scan frame' in page.text
        # the Watchlist's policy: no inline script, the bucket only for the logo list (the Terminal's issuer logos)
        csp = page.headers['content-security-policy']
        assert csp == main.WATCHLIST_CSP and "script-src 'self';" in csp and 'connect-src' in csp
        asset = c.get('/pattern_scan-app/assets/probe-1.js')
        assert asset.status_code == 200 and asset.headers['cache-control'] == ('private' if LAB else 'public') + ', max-age=31536000, immutable'
    live = dataclasses.replace(live_of(settings), environment='local')
    with TestClient(create_app(live, store, FakeOrc())) as c:
        sign_in_admin(c, store)                                                     # '*' past the second factor
        want = 404 if LAB else 200                                                  # a lab tab never on the live site, '*' included
        assert c.get('/pattern_scan-app/').status_code == want and c.get('/pattern_scan').status_code == want
        assert c.get('/api/v1/auth/session').json()['lab_tabs'] == []


def test_the_tab_is_declared_and_not_named_in_the_shell():
    """While the tab is lab (CP53 B) its entry is the declaration's (catalog/lab_tabs.json: the name, the user's choice
    "Pattern Scan", and the rail icon of F3: a pole and its flag over a base line), and no public shell file names it; at
    its release the entry moves into the shell (LIVE_PROMOTION.md section 3)."""
    page = (main.STATIC / 'index.html').read_text() + (main.STATIC / 'edge-app.js').read_text()
    labels = (main.STATIC / 'edge-labels.js').read_text()
    if not LAB:
        assert 'pattern_scan: { nav:"Pattern Scan", frameTitle:"Pattern Scan" }' in labels and '[EdgeLabels.pattern_scan.nav, "pattern_scan"]' in page
        return
    assert [t for t in lab_tabs.CURRENT.tabs if t['id'] == 'pattern_scan'] == [{'id': 'pattern_scan', 'label': 'Pattern Scan', 'icon': [
        'M3.5 20h17', 'M5 16.5 9.5 5.5', 'M9.5 5.5l9 3.5M9.5 10.5l9 3.5', 'M17 16.5l3-3']}]
    for text in (page, labels):
        assert 'pattern_scan' not in text and 'Pattern Scan' not in text
    assert '"pattern_scan"' not in page.split('const OWNER_PAGES = ')[1].split(';')[0]   # its data is the worker's, not terminal-api's


def test_the_shell_opens_the_pattern_scan_frame(settings, store, frame):
    """The real shell in Chromium: the admin's rail ends with Pattern Scan (a lab tab: the entry the session answer hands,
    CP53 B); the tab opens /pattern_scan with the page's frame and title; the page's edge-nav message (Open in Terminal)
    switches the shell to the Terminal; the address opens it."""
    playwright = pytest.importorskip('playwright.sync_api')
    from test_screener import serve
    local, stop = serve(settings, store)
    try:
        with playwright.sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=['--no-sandbox'])
            try:
                page = browser.new_page()
                page.route('https://fonts.*/*', lambda route: route.abort())
                page.goto(local.origin + '/monitor')
                page.locator('#auth-login').fill('owner')
                page.locator('#auth-password').fill('local-test-password')
                page.get_by_role('button', name='Sign In', exact=True).click()
                tabs = page.locator('.side-nav > button[class*="nav-"]')
                tabs.first.wait_for()
                labels = [tabs.nth(k).get_attribute('aria-label') for k in range(tabs.count())]
                last = [t['label'] for t in lab_tabs.CURRENT.tabs]
                assert labels[-len(last):] == last and 'Pattern Scan' in labels, labels      # the lab tabs last, as declared
                # released (EXEC-LIVE-PARITY stage 3): the beta's admin keeps the order the rail had
                order = [x for x in ('Alerts', 'Pattern Scan', 'New Screener', *last) if x in labels]     # a page whose data is not set up here is left out
                assert LAB or labels[-len(order):] == order, labels
                assert page.locator('.side-nav button.nav-pattern_scan svg').count() == 1          # its icon is drawn
                page.locator('.side-nav button.nav-pattern_scan').click()
                page.wait_for_url(local.origin + '/pattern_scan')
                frame_el = page.locator('iframe.terminal-frame')
                assert frame_el.get_attribute('src').endswith('/pattern_scan-app/') and frame_el.get_attribute('title') == 'Pattern Scan'
                assert page.title() == 'EDGE — Pattern Scan'
                assert page.locator('.side-nav button.nav-pattern_scan').get_attribute('aria-current') == 'page'
                page.frame_locator('iframe.terminal-frame').locator('body[data-ready="1"]').wait_for()
                page.frame_locator('iframe.terminal-frame').locator('#go').click()
                page.wait_for_url(local.origin + '/terminal')
                page.goto(local.origin + '/pattern_scan')
                page.locator('iframe.terminal-frame[src$="/pattern_scan-app/"]').wait_for()
                assert page.title() == 'EDGE — Pattern Scan'
            finally:
                browser.close()
    finally:
        stop()
