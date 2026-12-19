"""ERRORS M821, KNOWN SLOP KS-33 (the user 2026-12-17, two screenshots of the live site: "MAPI" with the Flow Timeline and
the Broker activity panel loading, then BBCA with broker data locked; the go for the fix: "jalankan ini"). In a real
browser, EDGE's shell holding the built Terminal page (harness: tests/e2e_people.py):

- nothing that depends on who is looking changes once it is drawn: the ticker, the locks (broker data, events, a bond),
  the side panels shown, folded or open, the Flow Timeline shown or locked, the timeframe buttons and the Events button,
  recorded in the Terminal's frame at every animation frame and DOM change from its first script to after the chart;
- for a principal whose ticker is published, what it holds is drawn before the chart (main.ts paintRights, at the
  ticker's /bundle answer), not with it;
- the Terminal's frame reads neither /api/v1/auth/session nor /api/v1/auth/guest: it takes the answer the shell holds
  (shared/edge-session.ts fromShell, item B).

For a visitor (with and without another account's panel folds kept in the browser), a Free account and a Paid account
(fresh, and with a kept ticker). Needs EDGE_TEST_POSTGRES_URL, Playwright with EDGE_TEST_CHROMIUM and the built
Terminal page."""
import dataclasses
import json
import re

import pytest

playwright = pytest.importorskip('playwright.sync_api')

from e2e_people import CHROMIUM, ROOT, Live, browser_context, sign_in, signed_in_workspace, terminal_drawn  # noqa: E402
from test_phase3a_gates import paid_user  # noqa: E402
from test_principal import make_user  # noqa: E402

# every element whose value depends on the principal (KS-33), read in the Terminal's frame; a hidden part reads 'hidden'
RECORD = r"""
(() => {
  const vis = el => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const id = n => document.getElementById(n);
  const snap = () => {
    const b = document.body, ws = id('workspace');
    if (!b || !ws) return null;
    const tg = id('timeframeGroup');
    return {
      pending: b.classList.contains('rights-pending'),
      sym: vis(id('symbolPill')) ? (id('symText')?.textContent || '') : 'hidden',
      lockedBroker: b.classList.contains('locked-broker'), lockedEvents: b.classList.contains('locked-events'),
      bond: b.classList.contains('fi-mode'),
      stats: vis(id('statsPanel')) ? (ws.classList.contains('left-collapsed') ? 'folded' : 'open') : 'hidden',
      broker: vis(id('brokerPanel')) ? (ws.classList.contains('right-collapsed') ? 'folded' : 'open') : 'hidden',
      flow: vis(id('flowPanel')) ? (id('flowLock') ? 'locked' : 'open') : 'hidden',
      tfs: vis(tg) ? [...tg.querySelectorAll('button')].map(x => x.dataset.timeframe + (x.disabled ? '-' : '')).join(' ') : 'hidden',
      events: vis(id('evBtn')) ? (document.querySelector('#evBtn .ev-lock') ? 'locked' : 'open') : 'hidden',
      chart: !!document.querySelector('#chart canvas'),
      // EXEC-REFINE-17DEC RF45 (ERRORS M1002): the page's frame drawn from this browser's settings, not from the data
      exch: vis(document.querySelector('#symbolPill .exchange')),
      logoSlot: !!document.querySelector('#symbolPill .tk-pill'),
      rail: vis(id('rpRail')) || (vis(id('brokerPanel')) ? 'folded-label:' + vis(document.querySelector('#brokerPanel .rail-label')) : 'no panel'),
      drawCol: vis(document.querySelector('.chart-wrap > .dr-bar')),
      alert: vis(id('alertBtn')), layout: vis(id('layoutBtn')) ? (id('layoutBtn').querySelector('.lay-name')?.textContent || '') : 'hidden',
      full: vis(id('fullBtn')), grid: !!id('mcGridBtn'),
      flowFold: document.querySelector('.main-col')?.classList.contains('flow-collapsed') || false,
    };
  };
  const seen = window.__rights = [];
  let last = '', painted = false;
  // nothing is painted before the first animation frame (the page's style sheets block rendering until loaded), so the
  // DOM's unstyled state before it is no paint
  const take = () => {
    if (!painted) return;
    const s = snap(); if (!s) return;
    const key = JSON.stringify(s);
    if (key !== last) { last = key; seen.push({ t: Math.round(performance.now()), ...s }) }
  };
  new MutationObserver(take).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  const tick = () => { painted = true; take(); if (!window.__rightsStop) requestAnimationFrame(tick) };
  requestAnimationFrame(tick);
})();
"""
KEYS = ('sym', 'lockedBroker', 'lockedEvents', 'bond', 'stats', 'broker', 'flow', 'tfs', 'events')
# RF45 (ERRORS M1002, the user 2026-12-19: "A adalah pertama kali terminal dibuka / abis refresh, B setelahnya after x
# miliseconds"): the parts drawn from the browser's settings are drawn with the first paint too and never change after it
CHROME = ('exch', 'logoSlot', 'rail', 'drawCol', 'alert', 'layout', 'full', 'grid', 'flowFold')


@pytest.fixture
def live(settings, store, monkeypatch):
    on = Live(dataclasses.replace(settings, guests_enabled=True), store, monkeypatch)
    on.terminal.apply_header = True
    try:
        yield on
    finally:
        on.close()


@pytest.fixture
def chromium(live):
    if not (ROOT / 'static' / 'terminal-app' / 'index.html').is_file():
        pytest.skip('the Terminal page is not built (cd apps/edge-bff/terminal && npm run build)')
    with playwright.sync_playwright() as pw:
        # Chromium from 1.5x refuses a page's fetch of the fake bucket (a public name mapped to 127.0.0.1) as a local
        # network access; the flag keeps the harness's mapping working there (CI's Chromium needs none)
        args = live.terminal.browser_args() + ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests']
        browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=args)
        try:
            yield browser
        finally:
            browser.close()


def watched(chromium, seed=None):
    """A page whose Terminal frame records its rights-dependent state (RECORD) and whose frame's session reads are
    counted. `seed`: localStorage keys written before the first script of the origin runs (once)."""
    ctx = browser_context(chromium)
    if seed:
        ctx.add_init_script("(() => { try { if (sessionStorage.getItem('m821_seeded')) return; sessionStorage.setItem('m821_seeded', '1');"
                            f" for (const [k, v] of Object.entries({json.dumps(seed)})) localStorage.setItem(k, v) }} catch (e) {{}} }})();")
    page = ctx.new_page()

    def inject(route):
        """the recorder as the frame document's first script (an init script runs in the frame's first about:blank
        window, which the same-origin navigation keeps, so it would never see the page); the test drops the document's
        CSP, which would refuse an inline script"""
        if route.request.resource_type != 'document':
            return route.continue_()
        answer = route.fetch()
        body = answer.text().replace('<head>', '<head><script>' + RECORD + '</script>', 1)
        headers = {k: v for k, v in answer.headers.items() if k.lower() not in ('content-security-policy', 'content-length', 'content-encoding')}
        route.fulfill(status=answer.status, headers=headers, body=body)
    page.route(re.compile(r'/terminal-app/(\?[^/]*)?$'), inject)
    page.reads = []
    page.on('request', lambda r: page.reads.append(r.url) if '/terminal-app/' in (r.frame.url or '')
             and ('/api/v1/auth/session' in r.url or '/api/v1/auth/guest' in r.url) else None)
    return page


def recorded(page, who):
    """The Terminal drawn, then 1.5 s more recorded; the frame's snapshots (each a change of state)."""
    drawn, text = terminal_drawn(page)
    assert drawn, f'{who}: the Terminal did not draw: {text[:300]}'
    page.wait_for_timeout(1500)
    frame = next(f for f in page.frames if '/terminal-app/' in f.url)
    frame.evaluate('() => { window.__rightsStop = true }')
    return frame.evaluate('() => window.__rights')


def judge(snaps, who, before_chart=True):
    """KS-33: from the first snapshot the page shows (rights-pending off), no rights-dependent value changes; with
    `before_chart`, that first one comes before the chart is drawn. Returns the values shown."""
    shown = [s for s in snaps if not s['pending']]
    assert shown, f'{who}: the page never left rights-pending: {snaps[-3:]}'
    first = shown[0]
    for s in shown[1:]:
        changed = {k: (first[k], s[k]) for k in KEYS + CHROME if s[k] != first[k]}
        assert not changed, f'{who}: drawn, then changed at {s["t"]} ms (first shown at {first["t"]} ms): {changed}'
    assert first['sym'] not in ('', 'hidden'), f'{who}: shown without its ticker: {first}'
    if before_chart:
        assert not first['chart'], f'{who}: what the principal holds was drawn only with the chart: {first}'
    pending = [s for s in snaps if s['pending']]
    assert all(s['sym'] == 'hidden' and s['stats'] == s['broker'] == s['flow'] == 'hidden' for s in pending), \
        f'{who}: a rights-dependent part drawn while pending: {[s for s in pending if s["stats"] != "hidden"][:2]}'
    return first


def test_a_visitor_sees_bbca_with_broker_data_locked_from_the_first_paint(live, chromium):
    page = watched(chromium)
    page.goto(live.origin + '/terminal')
    first = judge(recorded(page, 'visitor'), 'visitor')
    assert first['sym'] == 'BBCA' and first['lockedBroker'] and first['broker'] == 'hidden' and first['flow'] == 'locked', first
    assert page.reads == [], f'the frame read the session itself: {page.reads}'
    # ERRORS M829: every note of the chart (here the history window of the visitor's plan) is a line of the one stack,
    # so a second note (the hourly or the 10-minute badge, an intraday note) is drawn under it, never over it
    frame = next(f for f in page.frames if '/terminal-app/' in f.url)
    notes = frame.evaluate('''() => {
      const box = el => { const r = document.createRange(); r.selectNodeContents(el); return [...r.getClientRects()].filter(b => b.width && b.height) };
      const all = [...document.querySelectorAll('.tf-note')];
      const over = [];
      all.forEach((a, i) => all.slice(i + 1).forEach(b => { if (box(a).some(x => box(b).some(y => x.left < y.right && y.left < x.right && x.top < y.bottom && y.top < x.bottom))) over.push([a.textContent, b.textContent]) }));
      return { n: all.length, alone: all.filter(n => !n.parentElement?.classList.contains('tf-notes')).map(n => n.textContent), over,
               history: document.querySelector('.tf-notes > .history-note')?.textContent || '' };
    }''')
    assert notes['history'].startswith('Last ') and notes['alone'] == [] and notes['over'] == [], notes


def test_a_visitor_with_another_accounts_panels_kept_open_never_sees_the_broker_panel(live, chromium):
    page = watched(chromium, {'ml.stats.collapsed': '0', 'ml.broker.collapsed': '0', 'ml.tfs': '["15m","1h"]'})
    page.goto(live.origin + '/terminal')
    first = judge(recorded(page, 'visitor, panels kept'), 'visitor, panels kept')
    assert first['broker'] == 'hidden' and first['stats'] == 'open', first
    assert page.reads == [], page.reads


def signed_in(chromium, live, name, paid=False):
    """A page signed in as a new account of the default plan (Free) or Paid, made in the database (no registration
    limit) and signed in through the page."""
    (paid_user(live.store, name) if paid else make_user(live.store, name, name + '-password'))
    page = watched(chromium)
    sign_in(page, live, name, name + '-password')
    signed_in_workspace(page)
    return page


def test_a_free_account_from_its_first_paint(live, chromium):
    page = signed_in(chromium, live, 'free_m821')
    page.reads.clear()
    page.reload()
    judge(recorded(page, 'free'), 'free')
    assert page.reads == [], f'the frame read the session itself: {page.reads}'


@pytest.mark.parametrize('kept', [None, 'BBRI'])
def test_a_paid_account_from_its_first_paint(live, chromium, kept):
    page = signed_in(chromium, live, f'paid_m821_{(kept or "fresh").lower()}', paid=True)
    if kept:
        page.evaluate("t => localStorage.setItem('ml.symbol', t)", kept)
    page.reads.clear()
    page.reload()
    # fresh: the page's default ticker (MAPI) is not published by the fake, so nothing is drawn before the chart (no
    # /bundle answer to draw from) and the chart draws the first published ticker: drawn once, never changed
    first = judge(recorded(page, f'paid {kept}'), f'paid {kept}', before_chart=bool(kept))
    assert not first['lockedBroker'] and first['flow'] == 'open' and first['broker'] in ('folded', 'open'), first
    if kept:
        assert first['sym'] == kept, first
    assert page.reads == [], f'the frame read the session itself: {page.reads}'
