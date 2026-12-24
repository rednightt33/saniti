"""EXEC-REFINE-23DEC UD538 A (the user 2026-12-24: "1A"): the saved layout the Terminal had open comes back with the tabs at the
next sign-in, its name and its drawings at once (ERRORS M1029). In Chromium through the shell with a real edge-bff and its
database:
- a sign-out keeps which layout was open and clears the browser (M473); the sign-in shows it at the first paint, with its
  drawings and without an unsaved mark, and writes nothing into it; a change after that is saved into it;
- chart settings another device changed meanwhile (they follow the account, the mark does not) are neither shown under the
  layout's name nor saved into it, at a sign-in and at a reload; with Autosave off nothing is replaced;
- a layout deleted or renamed meanwhile: a sentence and no layout; its new name.
The copy's rules are screener/tests/page/workspace-account.test.ts, the fingerprint terminal/tests/data/layouts.test.ts.
Needs EDGE_TEST_POSTGRES_URL, Playwright with EDGE_TEST_CHROMIUM and the built Terminal page."""
import json

import pytest

from app import main
from e2e_people import CHROMIUM, PINNED_ROOM, Live, browser_context, db
from test_account_tabs_browser import enter, leave, open_ticker, rail
from test_alert_chart_browser import saved
from test_layout_drawings import line

SWING = 'lay_' + '1' * 32
STATE = {'ml.tf': 'D', 'ml.chart.style': 'line', 'ml.flow.h': '180'}
SHOWN = '''() => { const f = document.querySelector('.ws-frame.on'), d = f && f.contentDocument;
    if (!d || !d.querySelector('#layoutBtn[data-live]')) return null;
    return { sym:d.querySelector('#symText').textContent, layout:d.querySelector('#layoutBtn .lay-name').textContent, dirty:!!d.querySelector('#layoutBtn .lay-dirty'),
      style:localStorage.getItem('ml.chart.style'), drawings:f.contentWindow.__mlDrawingLayout(), says:(d.querySelector('.lay-toast.show span') || {}).textContent || '' } }'''
# every name the Layout button is painted with, frame by frame (KNOWN SLOP KS-33)
SEEN = '''() => { window.__names = []; const look = () => { requestAnimationFrame(look); const f = document.querySelector('.ws-frame.on'); if (!f) return;
    let d = null; try { d = f.contentDocument } catch { return }
    const n = d && document.querySelector('.ws-load').hidden && d.querySelector('#layoutBtn .lay-name');
    if (n && window.__names.at(-1) !== n.textContent) window.__names.push(n.textContent) }; look() }'''


def shown(page, seconds=30, **want):
    got = None
    for _ in range(seconds * 10):
        try:
            got = page.evaluate(SHOWN)
        except Exception:  # noqa: BLE001 - the frame is loading
            got = None
        if got and all(got[k] == v for k, v in want.items()):
            return got
        page.wait_for_timeout(100)
    raise AssertionError(f'{want} not shown: {got}')


def write(page, path, body, method='PUT'):
    """a write of this account from a page of it, as another device sends it"""
    return page.evaluate('''async ([path, body, method]) => { const r = await fetch('/api/v1/' + path, { method, credentials:'same-origin',
        headers:{ 'content-type':'application/json', 'X-CSRF-Token':Edge.auth.csrf_token }, body:body === null ? undefined : JSON.stringify(body) });
        if (!r.ok) throw new Error(path + ' ' + r.status + ' ' + await r.text()); return r.status === 204 ? null : r.json() }''', [path, body, method])


def preference(store, page, key, value):
    row = db(store, 'SELECT version FROM edge_bff.user_preferences WHERE pref_key=%s', key)
    write(page, f'preferences/{key}', {'value': value, 'version': row[0]['version'] if row else None})


@pytest.fixture
def two(settings, store, monkeypatch):
    """one account on two devices: `page` with the layout Swing open on BBRI, `other` with only the shell"""
    if not (main.TERMINAL_APP / 'index.html').is_file():
        pytest.skip('the terminal page is not built (npm run build in terminal/)')
    playwright = pytest.importorskip('playwright.sync_api')
    live = Live(settings, store, monkeypatch, multiuser=False, workspace_tabs=True)
    for table in ('user_preferences', 'terminal_layouts', 'terminal_drawings'):
        db(store, f'DELETE FROM edge_bff.{table}')
    with playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=live.terminal.browser_args())

        def person():
            ctx = browser_context(browser)
            ctx.add_init_script(PINNED_ROOM)
            page = ctx.new_page()
            page.errors, page.puts = [], []
            page.on('pageerror', lambda e: page.errors.append(str(e)))
            page.on('request', lambda r: page.puts.append(r.post_data) if r.method == 'PUT' and '/terminal/layouts/' in r.url else None)
            page.goto(live.origin + '/login')
            enter(page)
            return page
        other = person()
        write(other, f'terminal/layouts/{SWING}', {'name': 'Swing', 'state': STATE, 'summary': 'D'})
        write(other, f'terminal/drawings/BBRI/chart?layout={SWING}', {'drawings': [line('d1', 4000)]})
        page = person()
        rail(page, 'terminal')
        open_ticker(page, 'BBRI')
        shown(page, layout='Layout')
        f = page.frame_locator('.ws-frame.on')
        f.locator('#layoutBtn').click()
        f.locator(f'.lay-open[data-open="{SWING}"]').click()
        shown(page, layout='Swing', style='line', drawings=SWING)
        page.wait_for_timeout(3500)                                      # the opened layout settles (its base is the page's own writing)
        assert shown(page)['dirty'] is False
        page.puts.clear()
        try:
            yield page, other, store
        finally:
            browser.close()
            live.close()


def test_the_open_layout_comes_back_at_the_next_sign_in(two):
    page, _other, store = two
    was = saved(store, SWING)
    leave(page)
    kept = json.loads(db(store, "SELECT value FROM edge_bff.user_preferences WHERE pref_key='edge-workspace-account'")[0]['value'])['lay']
    assert (kept['id'], kept['name']) == (SWING, 'Swing') and kept['set']['ml.flow.h'] == '180' and 'ml.layout.with' in kept['set'], kept
    assert page.evaluate("Object.keys(localStorage).filter(k => /^ml\\.(layout|flow\\.h)/.test(k))") == []           # M473

    reads = []
    page.on('request', lambda r: reads.append(r.url.split('/terminal/')[1]) if r.method == 'GET' and '/terminal/drawings?' in r.url else None)
    page.evaluate(SEEN)
    enter(page)
    shown(page, sym='BBRI', layout='Swing', style='line', drawings=SWING, dirty=False)
    page.wait_for_timeout(4000)                                          # past the autosave's wait
    assert shown(page) == {'sym': 'BBRI', 'layout': 'Swing', 'dirty': False, 'style': 'line', 'drawings': SWING, 'says': ''}
    assert page.evaluate('window.__names') == ['Swing']
    assert reads and all(f'layout={SWING}' in r for r in reads), reads     # its drawings, never those kept without a layout first
    assert page.puts == [] and saved(store, SWING) == was

    # a change now is the layout's, saved by itself
    page.frame_locator('.ws-frame.on').locator('#timeframeGroup button[data-timeframe="W"]').click()
    for _ in range(100):
        if saved(store, SWING)['state']['ml.tf'] == 'W':
            break
        page.wait_for_timeout(100)
    now = saved(store, SWING)
    assert now['state']['ml.tf'] == 'W' and now['state']['ml.chart.style'] == 'line' and now['state']['ml.flow.h'] == '180', now
    assert page.errors == []


def test_a_chart_changed_on_another_device_is_never_shown_nor_saved_as_the_layout(two):
    page, other, store = two
    was = saved(store, SWING)
    # at a sign-in
    leave(page)
    preference(store, other, 'ml.chart.style', 'candle')
    enter(page)
    shown(page, sym='BBRI', layout='Swing', style='line', drawings=SWING)
    page.wait_for_timeout(5000)
    assert shown(page)['dirty'] is False and page.puts == [] and saved(store, SWING) == was
    # at a reload of the browser
    preference(store, other, 'ml.chart.style', 'candle')
    page.reload()
    shown(page, sym='BBRI', layout='Swing', style='line', drawings=SWING)
    page.wait_for_timeout(5000)
    assert shown(page)['dirty'] is False and page.puts == [] and saved(store, SWING) == was
    # Autosave off: nothing is saved by itself, so nothing is replaced: the difference is an unsaved change
    page.evaluate("localStorage.setItem('ml.layout.autosave', '0')")
    preference(store, other, 'ml.chart.style', 'candle')
    page.reload()
    shown(page, sym='BBRI', layout='Swing', style='candle', dirty=True)
    leave(page)
    enter(page)
    shown(page, sym='BBRI', layout='Swing', style='candle', dirty=True)
    page.wait_for_timeout(2500)
    assert page.puts == [] and saved(store, SWING) == was and page.errors == []


def test_a_layout_renamed_or_deleted_meanwhile(two):
    page, other, store = two
    leave(page)
    write(other, f'terminal/layouts/{SWING}', {'name': 'Swing 2027', 'state': STATE, 'summary': 'D', 'revision': saved(store, SWING)['revision']})
    enter(page)
    shown(page, layout='Swing 2027', drawings=SWING, dirty=False)
    leave(page)
    write(other, f'terminal/layouts/{SWING}', None, 'DELETE')
    enter(page)
    got = shown(page, sym='BBRI', layout='Layout', drawings=None)
    assert 'was deleted on another device or tab' in got['says'] and page.errors == [], got
    page.reload()
    assert shown(page, sym='BBRI', layout='Layout')['says'] == ''


# EXEC-REFINE-23DEC D27 (UD609 A; ERRORS M1094, M1096): the chart's view, in the shell with the account
VIEW = '''() => { const w = document.querySelector('.ws-frame.on').contentWindow, c = w.__mcChart.ctx, r = c.chart.timeScale().getVisibleLogicalRange();
    return { n:Math.round((r.to - r.from) * 10) / 10, end:Math.round((r.to - c.dates.length) * 10) / 10 } }'''


def near(a, b):
    return abs(a['n'] - b['n']) < .3 and abs(a['end'] - b['end']) < .3


def test_a_zoom_is_there_when_the_tab_is_closed_at_once_and_opened_again(two):
    """the tab ended before the account had the zoom: this browser's own copy is the newer one, and goes to the account; a
    second device then opens on it"""
    page, other, store = two
    default = page.evaluate(VIEW)
    late = [0]
    page.on('request', lambda r: late.__setitem__(0, late[0] + 1) if r.method == 'PUT' and r.url.endswith('/preferences/ml.view') else None)

    def drag(px):
        b = page.locator('.ws-frame.on').bounding_box()
        x, y = b['x'] + b['width'] * .4, b['y'] + b['height'] * .35
        page.mouse.move(x, y)
        page.mouse.wheel(0, -100)
        page.wait_for_timeout(500)
        page.mouse.down()
        page.mouse.move(x + px, y, steps=6)
        page.wait_for_timeout(150)
        page.mouse.up()
    drag(120)
    page.wait_for_function('() => (JSON.parse(localStorage.getItem("edge-prefs-base") || "{}")["ml.view"] || 0) >= 1')      # the account holds the first
    drag(120)
    page.wait_for_timeout(100)
    left, sent = page.evaluate(VIEW), late[0]
    assert not near(left, default)
    page.reload()                                                        # within the second the write waits
    shown(page, layout='Swing')
    page.wait_for_timeout(700)
    assert near(page.evaluate(VIEW), left), (page.evaluate(VIEW), left, default)
    for _ in range(50):
        if late[0] > sent:
            break
        page.wait_for_timeout(100)
    assert late[0] > sent, 'the zoom kept in this browser never reached the account'
    page.wait_for_timeout(500)
    other.reload()
    rail(other, 'terminal')
    open_ticker(other, 'BBRI')
    shown(other, sym='BBRI')
    f = other.frame_locator('.ws-frame.on')
    f.locator('#layoutBtn').click()
    f.locator(f'.lay-open[data-open="{SWING}"]').click()
    f.get_by_role('button', name='Discard chart').click()                 # its own chart is no layout: the page asks
    shown(other, layout='Swing')
    other.wait_for_timeout(700)
    assert near(other.evaluate(VIEW), left), (other.evaluate(VIEW), left)
    assert page.errors == [] and other.errors == []
