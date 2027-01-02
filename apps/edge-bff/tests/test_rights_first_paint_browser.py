"""ERRORS M821, M1007, M1080, KNOWN SLOP KS-33: the Terminal is shown once, as the person left it.

- M821 (the user 2026-12-17, two screenshots of the live site: "MAPI" with the Flow Timeline and the Broker activity panel
  loading, then BBCA with broker data locked): what depends on who is looking.
- M1007 (2026-12-19: "A adalah pertama kali terminal dibuka / abis refresh, B setelahnya after x miliseconds"): what the
  browser keeps, the parts listed one by one.
- M1080 (2026-12-24: a reload of a maximised chart showed "sekilas atau sekelibat" the Flow Timeline and the panels; the go
  "Bangun semuanya"): whatever was kept. <html class="view-pending"> keeps the page unseen until it is built and settled
  (terminal/src/app/firstView.ts).

In a real browser, EDGE's shell holding the built Terminal page (harness: tests/e2e_people.py), every animation frame of the
Terminal's document from its first script to 1.5 s after the page is shown:

- while it is pending nothing is seen but the loading ring (and a message);
- in the first frame it is shown, the page is complete, and from then on nothing it holds moves, appears, goes or changes:
  the box of every element with an id, every button and every canvas, the words that depend on the person, and the picture
  on every canvas (a price scale that jumps is a changed picture);
- in the shell, the menu and the tabs a person keeps hidden are never seen, and the Terminal's frame keeps its box.

Which states: `STATES` gives a value to every setting the Terminal keeps, taken from the storage registry
(shared/edge-session.ts STORAGE), so a new setting fails test_every_kept_setting_of_the_terminal_is_opened until it is in a
state here or has a reason. Also the account's last right panel, late answers (drawings, events, broker rows) and a failed
load. The Terminal's frame reads neither /api/v1/auth/session nor /api/v1/auth/guest: it takes the answer the shell holds
(shared/edge-session.ts fromShell).

Needs EDGE_TEST_POSTGRES_URL, Playwright with EDGE_TEST_CHROMIUM and the built Terminal page."""
import dataclasses
import json
import re

import pytest

playwright = pytest.importorskip('playwright.sync_api')

from e2e_people import CHROMIUM, ROOT, Live, browser_context, price_rows, sign_in, signed_in_workspace, terminal_drawn  # noqa: E402
from test_layout_drawings import line  # noqa: E402
from test_phase3a_gates import paid_user  # noqa: E402
from test_principal import make_user  # noqa: E402

# the Terminal's document at every animation frame (what a person can see: a frame's end), a hidden part reads 'hidden'
RECORD = r"""
(() => {
  const vis = el => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const id = n => document.getElementById(n);
  const snap = () => {
    const b = document.body, ws = id('workspace'), tg = id('timeframeGroup'), col = document.querySelector('.main-col');
    return {
      sym: vis(id('symbolPill')) ? (id('symText')?.textContent || '') : 'hidden',
      lockedBroker: b.classList.contains('locked-broker'), lockedEvents: b.classList.contains('locked-events'),
      bond: b.classList.contains('fi-mode'),
      stats: vis(id('statsPanel')) ? (ws.classList.contains('left-collapsed') ? 'folded' : 'open') : 'hidden',
      broker: vis(id('brokerPanel')) ? (ws.classList.contains('right-collapsed') ? 'folded' : 'open') : 'hidden',
      view: id('brokerPanel')?.dataset.view || '',
      flow: vis(id('flowPanel')) ? (id('flowLock') ? 'locked' : 'open') : 'hidden',
      flowFold: col?.classList.contains('flow-collapsed') || false,
      tfs: vis(tg) ? [...tg.querySelectorAll('button')].map(x => x.dataset.timeframe + (x.disabled ? '-' : '')).join(' ') : 'hidden',
      events: vis(id('evBtn')) ? (document.querySelector('#evBtn .ev-lock') ? 'locked' : 'open') + id('evBtn').getAttribute('aria-pressed') : 'hidden',
      full: document.documentElement.classList.contains('ml-full'),
      layout: vis(id('layoutBtn')) ? id('layoutBtn').textContent.trim() : 'hidden',
      style: document.querySelector('#styleGroup .active')?.dataset.style || '', mode: document.querySelector('#modeGroup .active')?.dataset.mode || '',
      legend: document.querySelector('.chart-legend')?.innerText || '',
      chart: !!document.querySelector('#chart canvas'), dates: dates(), candles: dates().split(' to ').map(Number).reduce((a, b) => Math.round(b - a), 0),
    };
  };
  // the dates on the chart, as the first and last candle's place
  const dates = () => { const r = document.getElementById('chart')?.__smoothNav?.chart.timeScale().getVisibleLogicalRange(); return r ? [r.from, r.to].map(v => v.toFixed(1)).join(' to ') : '' };
  // an element by its id, else its place below the nearest one with an id
  const name = el => { if (el.id) return '#' + el.id; const p = el.parentElement;
    return p ? `${name(p)}>${el.localName}${el.classList[0] ? '.' + el.classList[0] : ''}:${[...p.children].indexOf(el)}` : el.localName };
  const boxes = () => { const out = {};
    for (const el of document.querySelectorAll('[id],button,canvas')) { if (!vis(el)) continue;
      const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
      out[name(el)] = [r.left, r.top, r.width, r.height].map(Math.round) }
    return out };
  const pictures = () => { const out = {};
    for (const c of document.querySelectorAll('canvas')) { if (!vis(c) || !c.width || !c.height) continue;
      const s = c.toDataURL(); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; out[name(c)] = h }
    return out };
  // the points of a canvas as it was first shown: a redraw may round a shade by one level (4 points, 163 for 164), which nobody sees
  const kept = {}, points = c => { try { return c.getContext('2d').getImageData(0, 0, c.width, c.height).data } catch (_) { return null } };
  const keepPictures = () => { for (const c of document.querySelectorAll('canvas')) if (vis(c) && c.width && c.height) kept[name(c)] = [c.width, c.height, points(c)] };
  const seenApart = k => { const was = kept[k], c = [...document.querySelectorAll('canvas')].find(x => vis(x) && name(x) === k); if (!was || !c || !was[2] || was[0] !== c.width || was[1] !== c.height) return true;
    const now = points(c); if (!now) return true;
    for (let i = 0; i < now.length; i++) if (Math.abs(now[i] - was[2][i]) > 8) return true;
    return false };
  // what a person sees of a pending page: nothing outside the ring and a message
  const seen = () => { const out = [];
    for (const el of document.body.querySelectorAll('*')) {
      if (el.closest('.ml-boot, .st-tip[role="alert"], script, style') || getComputedStyle(el).visibility === 'hidden') continue;
      const r = el.getBoundingClientRect(); if (r.width >= 1 && r.height >= 1) { out.push(name(el)); if (out.length > 4) break } }
    return out };
  const W = window.__view = { frames: 0, early: [], ring: [], first: null, changes: [], at: null };
  const same = (a, b) => a && b && a.every((v, i) => Math.abs(v - b[i]) <= 1);
  let shown = 0;
  const diff = (was, now, is) => [...new Set([...Object.keys(was), ...Object.keys(now)])].filter(k => !is(was[k], now[k])).map(k => [k, was[k] ?? null, now[k] ?? null]);
  const tick = () => {
    if (window.__viewStop) return;
    requestAnimationFrame(tick);
    if (!document.body || !document.getElementById('workspace')) return;
    const t = Math.round(performance.now());
    if (document.documentElement.classList.contains('view-pending')) {
      W.frames++;
      const s = seen(); if (s.length && W.early.length < 3) W.early.push([t, s]);
      const ring = document.querySelector('.ml-boot')?.textContent.trim() || ''; if (ring && W.ring[W.ring.length - 1] !== ring) W.ring.push(ring);
      return;
    }
    const now = { state: snap(), boxes: boxes() };
    if (!W.first) { W.first = { t, ...now, pictures: pictures() }; keepPictures(); W.at = t; return }
    const d = [...diff(W.first.state, now.state, (a, b) => a === b), ...diff(W.first.boxes, now.boxes, same)];
    if (++shown % 6 === 0) d.push(...diff(W.first.pictures, pictures(), (a, b) => a === b).filter(([k]) => seenApart(k)).map(([k]) => ['picture ' + k]));
    if (d.length && W.changes.length < 4) W.changes.push([t - W.at, d.length, d.slice(0, 12)]);
  };
  requestAnimationFrame(tick);
})();
"""

# the shell at every animation frame: the parts seen inside the window, and the box of the Terminal's frame
SHELL = r"""
(() => {
  if (window !== window.top) return;
  const on = s => { const el = document.querySelector(s); if (!el) return false; const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && getComputedStyle(el).visibility !== 'hidden' };
  const S = window.__shell = { seen: [], frame: [] };
  const tick = () => { requestAnimationFrame(tick);
    for (const s of ['.side-nav', '.ws-strip']) if (on(s) && !S.seen.some(x => x[0] === s)) S.seen.push([s, Math.round(performance.now())]);
    // the frame a person can see: one held while the session is read (UD601 step 3) is laid out before the shell is
    const f = document.querySelector('iframe.terminal-frame'); if (!f || getComputedStyle(f).visibility === 'hidden') return;
    const r = f.getBoundingClientRect(), b = [r.left, r.top, r.width, r.height].map(Math.round).join(' ');
    if (S.frame[S.frame.length - 1] !== b) S.frame.push(b) };
  requestAnimationFrame(tick);
})();
"""

IND = [{'def': 'sma', 'params': {}, 'on': True}, {'def': 'rsi', 'params': {}, 'on': True}]
FLOW_LINE = [{'def': 'netbuyline', 'params': {'brokers': ['YP', 'CC']}, 'on': True}]
# every setting the Terminal keeps, in the states a person can leave it: name -> its keys and what the page must show
STATES = {
    'a maximised chart': ({'ml.chart.max': 'price', 'ml.stats.collapsed': '0', 'ml.broker.collapsed': '0'}, {'flow': 'hidden', 'broker': 'folded'}),
    'a maximised chart with the right panel': ({'ml.chart.max': 'price|r', 'ml.broker.collapsed': '0'}, {'flow': 'hidden', 'broker': 'open'}),
    'full screen': ({'ml.full': '1', 'ml.stats.collapsed': '0', 'ml.broker.collapsed': '0'}, {'full': True}),
    'full screen with both panels': ({'ml.full': '1rs', 'ml.stats.collapsed': '0', 'ml.broker.collapsed': '0'}, {'full': True}),
    'panels and the Flow Timeline sized': ({
        'ml.stats.collapsed': '0', 'ml.stats.w': '360', 'ml.stats.order': '[]', 'ml.broker.collapsed': '0', 'ml.broker.w': '464',
        'ml.broker.sections': '{}', 'ml.flow.ratio': '0.45', 'ml.flow.h': '260', 'ml.flow.pin': '1', 'ml.flow.collapsed': '0',
        'ml.flow.filters': '{"boards":["RG"],"investors":["Foreign"],"brokers":["YP"]}', 'ml.flow.cum': '0', 'ml.acc.top': '10',
        'ml.fd.top': '5', 'ml.ir.w': '60', 'ml.ir.view': 'std'}, {'stats': 'open', 'broker': 'open', 'flow': 'open'}),
    'a line of returns and nothing else': ({
        'ml.chart.style': 'line', 'ml.chart.mode': 'return', 'ml.vol.removed': '1', 'ml.vol.on': '0', 'ml.legend.hidden': '1',
        'ml.events.v1': '{"on":false}', 'ml.flow.collapsed': '1', 'ml.session.lines': '0', 'ml.tf': 'W', 'ml.fi.metric': 'price'},
        {'style': 'line', 'mode': 'return', 'flowFold': True}),
    'indicators, a series and a drawing tool': ({
        'ml.ind.v1': json.dumps(IND), 'ml.ind.filters': '0', 'ml.assets.v1': '[{"ticker":"TLKM","opts":{"flow":true}}]',
        'ml.assets.flow.h.TLKM': '140', 'ml.assets.defaults': '{}', 'ml.draw.magnet': '1'}, {}),
    'an indicator maximised': ({'ml.ind.v1': json.dumps(IND), 'ml.chart.max': '1'}, {}),
    # EXEC-REFINE-23DEC D27: the dates and the price axis a chart was left on (data/viewKeep.ts: 60 candles, the last ten out of view)
    'a chart left zoomed': ({'ml.view': json.dumps({'|0|BBRI|d': {'n': 60, 'e': -10}, '|0|TLKM|d': {'n': 60, 'e': -10}})}, {'candles': 60}),
}
# the settings that decide nothing of the first view, with the reason
NO_VIEW = {
    'ml.symbol': 'every signed-in test here opens on it (test_a_paid_account_from_its_first_paint)',
    'ml.tfs': 'the timeframes offered last time: the answer of this load decides (tests above seed it)',
    'ml.logo.seen': 'the logo version, drawn in the ticker\'s fixed slot',
    'ml.calc.cost': 'where an indicator is computed, not what is drawn',
    'ml.ind.favs': 'inside the Indicators window, closed at the start', 'ml.ind.box': 'as ml.ind.favs', 'ml.ind.navw': 'as ml.ind.favs',
    'ml.wl.list': 'which list the Watchlist panel shows (test_the_last_right_panel_is_there_from_the_first_paint opens it)',
    'ml.grid': 'the chart arrangement: test_two_charts_are_arranged_from_the_first_paint',
    'mc.': 'the settings of charts 2-4: each chart is this same page in a frame of its own',
    'ml.layout.': 'the name on the Layout button and which layout the drawings belong to: '
        'test_a_saved_layout_opens_with_its_name_and_drawings',
    'ml.drawings.': 'drawings kept while the account cannot be reached; the account\'s own as ml.layout.',
    'ml.open.ask': 'the request the page sent last, sent earlier the next time: no setting (test_opening_ahead_browser.py)',
    'ml.win.': 'the places of floating windows, which open on a click', 'ml.winst.': 'as ml.win.',
}


@pytest.fixture
def live(settings, store, monkeypatch):
    on = Live(dataclasses.replace(settings, guests_enabled=True, visitor_view=False), store, monkeypatch)
    on.terminal.apply_header = True
    try:
        yield on
    finally:
        on.close()


@pytest.fixture
def live_tabs(settings, store, monkeypatch):
    on = Live(dataclasses.replace(settings, guests_enabled=True, visitor_view=False), store, monkeypatch, workspace_tabs=True)
    on.terminal.apply_header = True
    try:
        yield on
    finally:
        on.close()


def launched(terminal):
    if not (ROOT / 'static' / 'terminal-app' / 'index.html').is_file():
        pytest.skip('the Terminal page is not built (cd apps/edge-bff/terminal && npm run build)')
    pw = playwright.sync_playwright().start()
    # Chromium from 1.5x refuses a page's fetch of the fake bucket (a public name mapped to 127.0.0.1) as a local
    # network access; the flag keeps the harness's mapping working there (CI's Chromium needs none)
    args = terminal.browser_args() + ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests']
    browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=args)
    try:
        yield browser
    finally:
        browser.close()
        pw.stop()


@pytest.fixture
def chromium(live):
    yield from launched(live.terminal)


@pytest.fixture
def chromium_tabs(live_tabs):
    yield from launched(live_tabs.terminal)


def watched(chromium, seed=None):
    """A page whose shell and Terminal frame record what they show (SHELL, RECORD) and whose frame's session reads are
    counted. `seed`: localStorage keys written before the first script of the origin runs (once)."""
    ctx = browser_context(chromium)
    if seed:
        ctx.add_init_script("(() => { try { if (sessionStorage.getItem('m821_seeded')) return; sessionStorage.setItem('m821_seeded', '1');"
                            f" for (const [k, v] of Object.entries({json.dumps(seed)})) localStorage.setItem(k, v) }} catch (e) {{}} }})();")
    ctx.add_init_script(SHELL)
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


def terminal_frame(page):
    return next(f for f in page.frames if '/terminal-app/' in f.url)


def recorded(page, who):
    """The Terminal drawn, then 1.5 s more recorded: the frame's record."""
    drawn, text = terminal_drawn(page)
    assert drawn, f'{who}: the Terminal did not draw: {text[:300]}'
    page.wait_for_timeout(1500)
    frame = terminal_frame(page)
    frame.evaluate('() => { window.__viewStop = true }')
    view = frame.evaluate('() => window.__view')
    # what Reset chart view (Alt + R) shows on this page at this size
    frame.evaluate("() => document.getElementById('chart').__smoothNav?.nav.reset()")
    page.wait_for_timeout(700)
    view['reset'] = frame.evaluate('''() => { const n = document.getElementById('chart').__smoothNav, r = n?.chart.timeScale().getVisibleLogicalRange();
        return r ? [r.from, r.to] : null }''')
    # a pane's legend, the room its scale keeps over the drawing and what decides it (paneRoom.ts): filter boxes on the row, a narrow chart
    view['rooms'] = frame.evaluate('''() => { const c = document.getElementById('chart').__smoothNav?.chart; if (!c) return [];
        return c.panes().slice(1).flatMap((p, k) => { const er = p.getHTMLElement().getBoundingClientRect();
          const row = [...document.querySelectorAll('.ind-row')].find(r => { const t = r.getBoundingClientRect().top; return r.offsetHeight && t >= er.top - 2 && t < er.bottom });
          if (!row) return []; let m; try { m = c.priceScale('right', k + 1).options().scaleMargins.top } catch (_) { return [] }
          return [{ legend:row.offsetHeight, room:Math.round(m * er.height), pane:Math.round(er.height), narrow:document.documentElement.classList.contains('ind-narrow'),
            boxes:[...row.querySelectorAll(':scope > .ind-flt, :scope > .ind-fltbtn')].some(b => b.offsetWidth > 0) }] }) }''')
    return view


def judge(view, who, own_view=False):
    """KS-33: nothing but the ring before the page is shown; shown complete; nothing changes after. Returns the state.
    `own_view`: the chart was left on dates of its own, so it does not open on what Reset chart view shows."""
    assert view['first'], f'{who}: the page was never shown (html.view-pending stayed)'
    assert view['frames'], f'{who}: the page was never pending: it was drawn from its first frame'
    assert not view['early'], f'{who}: seen before the page was ready: {view["early"]}'
    assert view['ring'], f'{who}: no loading ring while the page was pending'
    first = view['first']['state']
    assert first['chart'] and first['sym'] not in ('', 'hidden'), f'{who}: shown before it was complete: {first}'
    assert not view['changes'], f'{who}: shown, then changed (ms after it was shown, how many, which): {view["changes"]}'
    # the opening range was set while the chart was wider than it is shown: 225 days on the screen, 252 asked (M1080)
    if view['reset'] and not own_view:
        opened = [float(v) for v in first['dates'].split(' to ')]
        assert all(abs(a - b) < 1 for a, b in zip(opened, view['reset'])), f'{who}: opened on the candles {opened}, Reset chart view shows {view["reset"]}'
    for r in view['rooms']:
        # UD657 (ERRORS M1150): under filter boxes, words of more than one line (M1080, M1411) or, in a narrow chart, any words;
        # beside a title of one line the drawing reaches 8 % under the pane's top, and no room is kept that nothing needs
        under = r['legend'] + 9 if r['boxes'] or r['legend'] > 30 else r['legend'] + 4 if r['narrow'] else 0
        need = max(r['pane'] * .08, min(under, r['pane'] * (.65 if under > r['legend'] + 4 else .5)))
        assert abs(r['room'] - need) <= 3, f"{who}: a pane keeps {r['room']} px above its lines, {need:.0f} needed: {r}"
    return first


def signed_in(chromium, live, name, paid=False):
    """A page signed in as a new account of the default plan (Free) or Paid, made in the database (no registration
    limit) and signed in through the page."""
    (paid_user(live.store, name) if paid else make_user(live.store, name, name + '-password'))
    page = watched(chromium)
    sign_in(page, live, name, name + '-password')
    signed_in_workspace(page)
    return page


def keep(page, values):
    """settings kept as the Terminal writes them, then the page opened again on them"""
    page.evaluate("v => Object.entries(v).forEach(([k, x]) => localStorage.setItem(k, x))", {'ml.symbol': 'BBRI', **values})
    page.reads.clear()
    page.reload()


def broker_rows(ticker, sessions=60):
    """made-up broker rows of the last `sessions`, big enough to give the broker average a price of its own"""
    days = [r[0] for r in price_rows()[-sessions:]]
    doc = {'schema_version': 1, 'dataset': 'broker', 'ticker': ticker, 'year': 2026, 'columns': ['d', 'b', 'i', 'm', 'bv', 'sv', 'bl', 'sl']}
    rows = [(d, b, 'D' if b == 'YP' else 'F', 'RG', 4_000_000_000 + k * 9_000_000, 1_000_000_000, 10_000 + k, 2_000) for k, d in enumerate(days) for b in ('YP', 'CC')]
    return {**doc, **{c: [r[i] for r in rows] for i, c in enumerate(doc['columns'])}}


def event_rows(ticker):
    days = [r[0] for r in price_rows()[-40::13]]
    return {'schema_version': 1, 'dataset': 'events', 'ticker': ticker, 'columns': ['d', 'family', 'type', 'title'], 'd': days,
            'family': ['CORPORATE_ACTION'] * len(days), 'type': ['DIVIDEND'] * len(days), 'title': ['Dividend'] * len(days)}


# ---- who is looking (M821) -------------------------------------------------------------------------------------------

def test_a_visitor_sees_bbca_with_broker_data_locked_from_the_first_paint(live, chromium):
    page = watched(chromium)
    page.goto(live.origin + '/terminal')
    first = judge(recorded(page, 'visitor'), 'visitor')
    assert first['sym'] == 'BBCA' and first['lockedBroker'] and first['broker'] == 'hidden' and first['flow'] == 'locked', first
    assert page.reads == [], f'the frame read the session itself: {page.reads}'
    # ERRORS M829: every note of the chart (the hourly or the 10-minute badge, an intraday note) is a line of the one stack, drawn under
    # the one before, never over it; the history window has no line (the user 2026-12-27)
    notes = terminal_frame(page).evaluate('''() => {
      const box = el => { const r = document.createRange(); r.selectNodeContents(el); return [...r.getClientRects()].filter(b => b.width && b.height) };
      const all = [...document.querySelectorAll('.tf-note')];
      const over = [];
      all.forEach((a, i) => all.slice(i + 1).forEach(b => { if (box(a).some(x => box(b).some(y => x.left < y.right && y.left < x.right && x.top < y.bottom && y.top < x.bottom))) over.push([a.textContent, b.textContent]) }));
      return { n: all.length, alone: all.filter(n => !n.parentElement?.classList.contains('tf-notes')).map(n => n.textContent), over,
               history: document.querySelector('.tf-notes > .history-note')?.textContent || '' };
    }''')
    assert notes['history'] == '' and notes['alone'] == [] and notes['over'] == [], notes


def test_a_visitor_with_another_accounts_panels_kept_open_never_sees_the_broker_panel(live, chromium):
    page = watched(chromium, {'ml.stats.collapsed': '0', 'ml.broker.collapsed': '0', 'ml.tfs': '["15m","1h"]'})
    page.goto(live.origin + '/terminal')
    first = judge(recorded(page, 'visitor, panels kept'), 'visitor, panels kept')
    assert first['broker'] == 'hidden' and first['stats'] == 'open', first
    assert page.reads == [], page.reads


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
    first = judge(recorded(page, f'paid {kept}'), f'paid {kept}')
    assert not first['lockedBroker'] and first['flow'] == 'open' and first['broker'] in ('folded', 'open'), first
    if kept:
        assert first['sym'] == kept, first
    assert page.reads == [], f'the frame read the session itself: {page.reads}'


# ---- what is kept (M1007, M1080) -------------------------------------------------------------------------------------

def kept_settings():
    """the settings the Terminal keeps in localStorage, from the storage registry's own lines"""
    rows = re.findall(r"^\s*\{ key:'([^']+)', match:'(exact|prefix)', area:'local', .*?where:'([^']*Terminal[^']*)'", (ROOT / 'shared' / 'edge-session.ts').read_text(), re.M)
    return [(key, match) for key, match, _ in rows if key.startswith(('ml.', 'mc.'))]


def test_every_kept_setting_of_the_terminal_is_opened():
    kept = kept_settings()
    assert len(kept) > 30, 'the registry was not read: its lines changed'
    seeded = {k for keys, _ in STATES.values() for k in keys}
    lost = [key for key, match in kept if key not in NO_VIEW and not any(s == key if match == 'exact' else s.startswith(key) for s in seeded)]
    assert not lost, ('a setting the Terminal keeps (shared/edge-session.ts STORAGE) is in no state of STATES: add it with a value that '
                      f'changes the page, or to NO_VIEW with the reason it decides nothing of the first view: {lost}')
    known = {key for key, _ in kept}
    assert not [k for k in NO_VIEW if k not in known], 'NO_VIEW names a setting the registry does not hold'


@pytest.mark.parametrize('state', list(STATES))
def test_the_page_opens_as_it_was_left(live, chromium, state):
    keys, expected = STATES[state]
    page = signed_in(chromium, live, 'kept_' + re.sub(r'\W+', '_', state.lower())[:16].strip('_'), paid=True)
    keep(page, keys)
    first = judge(recorded(page, state), state, own_view='ml.view' in keys)
    assert {k: first[k] for k in expected} == expected, f'{state}: {first}'


def test_a_timeframe_switch_opens_on_its_own_dates_at_the_final_width(live, chromium):
    """the page built again in place: a chart maximised over open panels is built in the narrow box and widened, and opened on
    179 weeks where 104 were asked (M1080)"""
    page = signed_in(chromium, live, 'switch_dates', paid=True)
    keep(page, {'ml.chart.max': 'price', 'ml.stats.collapsed': '0', 'ml.broker.collapsed': '0'})
    recorded(page, 'the switch')
    frame, dates = terminal_frame(page), """() => { const n = document.getElementById('chart').__smoothNav, r = n && n.chart.timeScale().getVisibleLogicalRange();
        return r ? [r.from, r.to] : null }"""
    for tf in ('W', 'D'):
        frame.locator(f'button[data-timeframe="{tf}"]').first.click()
        page.wait_for_timeout(2500)
        opened = frame.evaluate(dates)
        frame.evaluate("() => document.getElementById('chart').__smoothNav.nav.reset()")
        page.wait_for_timeout(700)
        reset = frame.evaluate(dates)
        assert all(abs(a - b) < 1 for a, b in zip(opened, reset)), f'{tf}: opened on {opened}, Reset chart view shows {reset}'


@pytest.mark.parametrize('panel', ['alerts', 'watchlist'])
def test_the_last_right_panel_is_there_from_the_first_paint(live, chromium, panel):
    page = signed_in(chromium, live, f'panel_{panel}', paid=True)
    status = page.evaluate('''async panel => (await fetch('/api/v1/alerts/settings', { method: 'PUT', credentials: 'same-origin',
        headers: { 'content-type': 'application/json', 'X-CSRF-Token': Edge.auth.csrf_token }, body: JSON.stringify({ panel }) })).status''', panel)
    assert status == 200, status
    keep(page, {'ml.broker.collapsed': '0'})
    first = judge(recorded(page, panel), panel)
    assert first['view'] == panel and first['broker'] == 'open', first


def test_what_arrives_late_is_in_the_first_picture(live, chromium):
    """the events' rail and a broker line on the chart, their files 0.25 s behind the price: the page waits for them (within
    firstView.ts HOLD_MS), so the picture shown is the one that stays"""
    live.terminal.extra = {'broker': broker_rows, 'events': event_rows}
    page = signed_in(chromium, live, 'late_parts', paid=True)
    live.terminal.slow = {'broker/': 0.25, 'events/': 0.25}
    keep(page, {'ml.ind.v1': json.dumps(FLOW_LINE), 'ml.flow.collapsed': '0', 'ml.broker.collapsed': '1'})
    first = judge(recorded(page, 'late parts'), 'late parts')
    assert 'Net Buy' in first['legend'] or 'YP' in first['legend'], first['legend']
    assert terminal_frame(page).evaluate("() => document.querySelectorAll('.ev-layer > *').length") > 0, 'no event is drawn: the test proves nothing'


LAYOUT = 'lay_' + 'f1' * 16


def test_a_saved_layout_opens_with_its_name_and_drawings(live, chromium):
    """the open layout is the account's: its name on the Layout button and its drawings, each an answer that comes after the
    price; the page as it is first seen holds both"""
    page = signed_in(chromium, live, 'saved_layout', paid=True)
    drawn = line('d1', 9000)
    page.evaluate('''async ([id, line]) => {
        const put = (path, body) => fetch('/api/v1/terminal/' + path, { method: 'PUT', credentials: 'same-origin', headers: { 'content-type': 'application/json',
            'X-CSRF-Token': Edge.auth.csrf_token }, body: JSON.stringify(body) }).then(async r => { if (!r.ok) throw new Error(path + ' ' + r.status + ' ' + await r.text()); return r.json() });
        const state = { 'ml.tf': 'D', 'ml.chart.max': 'price' }, l = await put('layouts/' + id, { name: 'Swing plan', state, summary: 'D' });
        await put(`drawings/BBRI/chart?layout=${id}`, { drawings: [line] });
        localStorage.setItem('ml.layout.active', JSON.stringify({ id: l.layout_id, name: l.name, revision: l.revision }));
        localStorage.setItem('ml.layout.base', JSON.stringify(Object.entries(state)));
        localStorage.setItem('ml.layout.rebase', '1');
    }''', [LAYOUT, drawn])
    # opened as the Layout menu opens it: once it has settled nothing is an unsaved change; then a reload, as a person's
    keep(page, {'ml.tf': 'D', 'ml.chart.max': 'price'})
    page.wait_for_function("() => localStorage.getItem('ml.layout.rebase') === null", timeout=20000)
    keep(page, {})
    first = judge(recorded(page, 'saved layout'), 'saved layout')
    assert first['layout'] == 'Swing plan', first
    assert '"d1"' in terminal_frame(page).evaluate('() => window.marketLabDrawings.exportJSON()'), 'no drawing is there: the test proves nothing'


def test_two_charts_are_arranged_from_the_first_paint(live, chromium):
    """two charts beside each other: the page is seen with chart 1 in its half, its label and the line between them"""
    page = signed_in(chromium, live, 'two_charts', paid=True)
    keep(page, {'ml.grid': json.dumps({'a': '2h', 'active': 0, 'max': False, 'sync': {}, 'cells': {'1': {'s': 'TLKM'}}})})
    judge(recorded(page, 'two charts'), 'two charts')
    frame = terminal_frame(page)
    assert frame.evaluate("() => document.querySelectorAll('.mc-line').length") == 1, 'one chart: the test proves nothing'


@pytest.mark.parametrize('late', [0, .25])
def test_a_panes_lines_stay_below_its_legend(live, chromium, late):
    """half a window: the legend of Concentration HHI takes a second line once its values are there, and the pane had measured
    its room on one line, so the bars stood behind the text (M1080)"""
    live.terminal.extra = {'broker': lambda ticker: broker_rows(ticker, 400)}      # every day on the chart, as the real files
    live.terminal.slow = {'broker/': late} if late else {}
    page = signed_in(chromium, live, f'legend_room{int(late * 100)}', paid=True)
    keep(page, {'ml.ind.v1': json.dumps([{'def': 'FL14', 'params': {}, 'on': True}]),
                'ml.grid': json.dumps({'a': '2h', 'active': 0, 'max': False, 'sync': {}, 'cells': {'1': {'s': 'TLKM'}}})})
    view = recorded(page, 'the legend')
    judge(view, 'the legend')
    assert any(r['legend'] > 40 for r in view['rooms']), f'no legend of two lines: the test proves nothing: {view["rooms"]}'


def test_a_part_later_than_the_wait_does_not_keep_the_chart_back(live, chromium):
    live.terminal.extra = {'broker': broker_rows, 'events': event_rows}
    page = signed_in(chromium, live, 'too_late', paid=True)
    live.terminal.slow = {'broker/': 4}
    keep(page, {'ml.ind.v1': json.dumps(FLOW_LINE)})
    page.wait_for_function("() => document.querySelector('iframe.terminal-frame')?.contentWindow?.__view?.first", timeout=15000)
    frame = terminal_frame(page)
    waited = frame.evaluate("() => { const m = n => performance.getEntriesByName(n).pop()?.startTime; return [m('terminal:chart drawn') ?? m('chart drawn'), m('terminal:view shown') ?? m('view shown')] }")
    assert waited[0] and waited[1] and waited[1] - waited[0] < 1500, f'the chart waited for a slow answer: {waited}'


def test_a_failed_load_says_so_and_offers_the_way_on(live, chromium):
    page = signed_in(chromium, live, 'fails', paid=True)
    live.terminal.gone = {'price/'}
    keep(page, {'ml.chart.max': 'price'})
    page.wait_for_timeout(200)
    frame = None
    for _ in range(100):
        frame = next((f for f in page.frames if '/terminal-app/' in f.url), None)
        if frame and frame.evaluate("() => !!document.querySelector('.st-tip[role=\"alert\"]')"):
            break
        page.wait_for_timeout(100)
    seen = frame.evaluate('''() => { const vis = el => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
      return { message: [...document.querySelectorAll('.st-tip[role="alert"]')].filter(vis).map(e => e.textContent.trim()).join(' '), ring: vis(document.querySelector('.ml-boot')),
        sym: vis(document.getElementById('symbolPill')) && document.getElementById('symText').textContent, tfs: vis(document.getElementById('timeframeGroup')),
        flow: vis(document.getElementById('flowPanel')), broker: vis(document.getElementById('brokerPanel')) } }''')
    assert seen['message'] and not seen['ring'], seen
    assert seen['sym'] == 'BBRI' and seen['tfs'] and not seen['flow'] and not seen['broker'], seen


# ---- the shell around it (M1080) -------------------------------------------------------------------------------------

def test_the_shells_menu_and_tabs_kept_hidden_are_never_seen(live_tabs, chromium_tabs):
    page = signed_in(chromium_tabs, live_tabs, 'shell_room', paid=True)
    keep(page, {'ml.chart.max': 'price'})
    judge(recorded(page, 'in tabs'), 'in tabs')
    shell = page.evaluate('() => window.__shell')
    assert page.evaluate("() => !!document.querySelector('.ws-strip') && document.documentElement.dataset.roomTabs === 'hidden'"), 'no tabs: the test proves nothing'
    assert shell['seen'] == [], f'seen at a start on the Terminal, then hidden (ms): {shell["seen"]}'
    assert len(shell['frame']) == 1, f'the Terminal\'s frame changed its box while it loaded: {shell["frame"]}'
