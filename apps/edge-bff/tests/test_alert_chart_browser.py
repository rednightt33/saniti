"""EXEC-REFINE-23DEC D17 (the user 2026-12-23: "seharusnya alert page > klik alert > langsung buka layout yang ada alert
drawingnya disitu"): an alert's chart opens the Terminal on the layout that holds its drawing or indicator, on the alert's
ticker and timeframe, from every place outside the Terminal: the Alerts page (its row, Open chart) and a firing's toast. In
Chromium through the shell with a real edge-bff and its database (layouts, drawings, alerts):
- the layout opens as from the Terminal's Layout menu: the open layout is saved or left as it was, never changed by the
  alert's timeframe, and unsaved work is asked about; the alert's line is chosen on the chart;
- an alert without a layout opens the ticker and the timeframe on the layout open now, as before;
- a layout that no longer exists: the ticker and the timeframe, and a sentence that says so.
The rule that names an alert's layout is screener/tests/page/workspace-account.test.ts. Needs EDGE_TEST_POSTGRES_URL,
Playwright with EDGE_TEST_CHROMIUM and the built Terminal and Alerts pages."""
import json
import re

import pytest
from psycopg.types.json import Jsonb

from app import alerts as A
from app import main
from e2e_people import CHROMIUM, PINNED_ROOM, Live, browser_context, db
from test_account_tabs_browser import TABS, enter
from test_layout_drawings import line

SWING, DAILY, GONE = 'lay_' + '1' * 32, 'lay_' + '2' * 32, 'lay_' + '3' * 32
NOTIFY = {'toast': True, 'browser': False, 'email': False, 'sound': None}
IID = 'ab' * 8


def drawing(layout=None):
    return [{'kind': 'drawing', 'drawing': {'set_id': 'chart', 'drawing_id': 'd1', **({'layout_id': layout} if layout else {})},
             'subject': {'kind': 'price', 'field': 'close'}, 'op': 'crosses'}]


def indicator(layout):
    return [{'kind': 'test', 'test': {'kind': 'value'}, 'src': [{'at': 'test.lhs', 'iid': IID, 'layout_id': layout}]}]


ALERTS = {'line': ('BBRI', '1W', drawing(SWING)), 'gone': ('BBRI', '1W', indicator(GONE)), 'plain': ('TLKM', '1W', [{'kind': 'test', 'test': {'kind': 'value'}}])}


@pytest.fixture
def start(settings, store, monkeypatch, request):
    if not (main.TERMINAL_APP / 'index.html').is_file() or not (main.ALERTS_APP / 'index.html').is_file():
        pytest.skip('the terminal or the alerts page is not built (npm run build in terminal/ and alerts/)')
    monkeypatch.setattr(A, 'STREAM_POLL', 0.2)
    playwright = pytest.importorskip('playwright.sync_api')
    live = Live(settings, store, monkeypatch, multiuser=False, workspace_tabs=getattr(request, 'param', True))
    for table in ('user_preferences', 'alert_events', 'alerts', 'alert_settings', 'terminal_layouts', 'terminal_drawings'):
        db(store, f'DELETE FROM edge_bff.{table}')
    with playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=live.terminal.browser_args())
        ctx = browser_context(browser)
        ctx.add_init_script(PINNED_ROOM)
        page = ctx.new_page()
        page.errors = []
        page.on('pageerror', lambda e: page.errors.append(str(e)))
        page.goto(live.origin + '/login')
        enter(page)
        # two layouts, the alert's line drawn in the first only; the second is the one open
        page.evaluate('''async ([swing, daily, d1]) => {
            const put = (path, body) => fetch('/api/v1/terminal/' + path, { method:'PUT', credentials:'same-origin',
                headers:{ 'content-type':'application/json', 'X-CSRF-Token':Edge.auth.csrf_token }, body:JSON.stringify(body) }).then(async r => { if (!r.ok) throw new Error(path + ' ' + r.status + ' ' + await r.text()); return r.json() });
            await put('layouts/' + swing, { name:'Swing', state:{ 'ml.tf':'D', 'ml.chart.style':'line' }, summary:'D' });
            const l = await put('layouts/' + daily, { name:'Daily work', state:{ 'ml.tf':'D' }, summary:'D' });
            await put(`drawings/BBRI/chart?layout=${swing}`, { drawings:[d1] });
            const state = { 'ml.tf':'D' };
            for (const [k, v] of Object.entries(state)) localStorage.setItem(k, v);
            localStorage.setItem('ml.layout.active', JSON.stringify({ id:l.layout_id, name:l.name, revision:l.revision }));
            localStorage.setItem('ml.layout.base', JSON.stringify(Object.entries(state)));
        }''', [SWING, DAILY, line('d1', 4000)])
        with store.connect() as c:
            owner = c.execute('SELECT owner_key FROM edge_bff.terminal_layouts LIMIT 1').fetchone()['owner_key']
            for n, (name, (ticker, tf, conditions)) in enumerate(ALERTS.items()):
                c.execute('''INSERT INTO edge_bff.alerts(alert_id, owner_key, site, name, message, ticker, timeframe, conditions,
                    trigger, notify, status) VALUES (%s,%s,'beta',%s,'{{ticker}} moved',%s,%s,%s,'bar',%s,'active')''',
                          (aid(n), owner, name, ticker, tf, Jsonb(conditions), Jsonb(NOTIFY)))
        try:
            yield page, store
        finally:
            browser.close()
            live.close()
            with store.connect() as c:                       # the next test's layouts are in no alert (the store's own clean-up leaves alerts)
                c.execute('TRUNCATE edge_bff.alerts CASCADE')


def aid(n):
    return 'a_' + str(n) * 20


def alerts_page(page):
    page.locator('.side-nav .nav-alerts').click()
    for _ in range(200):
        f = next((f for f in page.frames if '/alerts-app/' in f.url), None)
        if f and f.locator('tr[data-id]').count():
            return f
        page.wait_for_timeout(100)
    raise AssertionError('the Alerts page did not load')


SHOWN = '''() => { const f = document.querySelector('.ws-frame.on') || document.querySelector('.terminal-page iframe.terminal-frame'), d = f && f.contentDocument;
    if (!d || !d.querySelector('#layoutBtn[data-live]')) return null;
    return { sym:d.querySelector('#symText').textContent, tf:(d.querySelector('#timeframeGroup button.active') || {}).dataset?.timeframe,
      layout:d.querySelector('#layoutBtn .lay-name').textContent, says:[...d.querySelectorAll('.lay-toast.show span, .lay-toast.show')].map(n => n.textContent).join(' ') } }'''


def wait_shown(page, seconds=30, **want):
    got = None
    for _ in range(seconds * 10):
        try:
            got = page.evaluate(SHOWN)
        except Exception:  # noqa: BLE001 - the frame is reloading
            got = None
        if got and all(got[k] == v for k, v in want.items()):
            return got
        page.wait_for_timeout(100)
    raise AssertionError(f'{want} not shown: {got}')


def saved(store, layout):
    return db(store, 'SELECT state, revision FROM edge_bff.terminal_layouts WHERE layout_id=%s', layout)[0]


def test_an_alert_opens_the_layout_that_holds_its_drawing(start):
    page, store = start
    f = alerts_page(page)
    # the row of an alert on a line drawn in Swing, while Daily work is the layout open
    f.locator(f'tr[data-id="{aid(0)}"] td').nth(1).click()
    wait_shown(page, sym='BBRI', tf='W', layout='Swing')
    assert page.evaluate(TABS)[0] == 'Alerts' and page.evaluate(TABS)[-1].startswith('>BBRI')      # a tab of its own (decision 3)
    assert json.loads(page.evaluate("localStorage.getItem('ml.layout.active')"))['id'] == SWING
    # the alert's line is on this chart, chosen (app/alerts.ts focus: the note would say it is elsewhere, or gone)
    page.wait_for_function("() => sessionStorage.getItem('edge-alert-focus') === null", timeout=15000)
    page.wait_for_timeout(1500)
    got = page.evaluate(SHOWN)
    assert got['says'] == '' and got['layout'] == 'Swing' and got['tf'] == 'W', got
    # the layout that was open is as it was: the alert's timeframe is not its own; nor is Swing changed by being opened
    page.wait_for_timeout(2500)
    assert saved(store, DAILY)['state']['ml.tf'] == 'D' and saved(store, SWING)['state']['ml.tf'] == 'D'

    # ⋯ > Open chart, the layout open already: no page is loaded again, the chart is asked for its timeframe only
    page.evaluate("() => { document.querySelector('.ws-frame.on').contentWindow.__same = 1 }")
    page.locator('.ws-tab', has_text='Alerts').click()
    f.locator(f'tr[data-id="{aid(0)}"] [data-act=menu]').click()
    f.get_by_role('menuitem', name='Open chart').click()
    wait_shown(page, sym='BBRI', tf='W', layout='Swing')
    page.wait_for_function("() => sessionStorage.getItem('edge-alert-focus') === null", timeout=15000)
    assert page.evaluate("document.querySelector('.ws-frame.on').contentWindow.__same") == 1

    # an alert without a layout: its ticker and timeframe, on the layout open now
    page.locator('.ws-tab', has_text='Alerts').click()
    f.locator(f'tr[data-id="{aid(2)}"] td').nth(1).click()
    wait_shown(page, sym='TLKM', tf='W', layout='Swing')

    # its layout was deleted: the ticker and the timeframe, and a sentence
    page.locator('.ws-tab', has_text='Alerts').click()
    f.locator(f'tr[data-id="{aid(1)}"] td').nth(1).click()
    got = wait_shown(page, sym='BBRI', tf='W', layout='Swing')
    for _ in range(100):
        if 'no longer exists' in (got or {}).get('says', ''):
            break
        page.wait_for_timeout(100)
        got = page.evaluate(SHOWN)
    assert "This alert's layout no longer exists. BBRI is shown without it." in got['says'], got
    assert [e for e in page.errors if 'edge-' in e or 'terminal-app' in e] == []


SEEN = '''() => { window.__seen = []; const look = () => { requestAnimationFrame(look); const f = document.querySelector('.ws-frame.on'); if (!f || !/terminal/.test(f.src)) return;
    let d = null; try { d = f.contentDocument } catch { return }
    if (!document.querySelector('.ws-load').hidden || !d) return;                     // the shell's cover is over the frame
    const n = d.querySelector('#layoutBtn .lay-name'), b = d.querySelector('#timeframeGroup button.active');
    const painted = el => el && getComputedStyle(el).visibility !== 'hidden';           // the page is kept unseen until it is complete (M1080)
    const s = (painted(n) ? n.textContent : '') + '|' + (painted(b) ? b.dataset.timeframe : '');
    if (window.__seen.at(-1) !== s) window.__seen.push(s) }; look() }'''


def test_a_new_tab_never_shows_the_layout_the_alert_is_not_in(start):
    """KNOWN SLOP KS-33: with a slow answer, neither the other layout's name nor its timeframe is painted, the page is loaded
    once, and its chart is not read on the other layout's timeframe"""
    page, store = start
    page.route(f'**/api/v1/terminal/layouts/{SWING}', lambda r: (page.wait_for_timeout(700), r.continue_())[1] if r.request.method == 'GET' else r.continue_())
    loads = []
    page.on('request', lambda r: loads.append(r.url) if r.is_navigation_request() and '/terminal-app/' in r.url else None)
    f = alerts_page(page)
    page.evaluate(SEEN)
    f.locator(f'tr[data-id="{aid(0)}"] td').nth(1).click()
    wait_shown(page, sym='BBRI', tf='W', layout='Swing')
    page.wait_for_timeout(500)
    seen = page.evaluate('window.__seen')
    assert seen[-1] == 'Swing|W' and {s for s in seen if s != '|'} <= {'|W', 'Swing|W'}, seen
    assert len(loads) == 1, loads


def test_a_layout_that_cannot_be_read_still_opens_the_ticker_and_the_timeframe(start):
    page, store = start
    page.route(f'**/api/v1/terminal/layouts/{SWING}', lambda r: r.abort() if r.request.method == 'GET' else r.continue_())
    f = alerts_page(page)
    f.locator(f'tr[data-id="{aid(0)}"] td').nth(1).click()
    got = wait_shown(page, sym='BBRI', tf='W', layout='Daily work')
    for _ in range(100):                                                 # and says why the layout is not there, once the layout was asked for again
        if got and got['says']:
            break
        page.wait_for_timeout(100)
        got = page.evaluate(SHOWN)
    assert got and got['says'], got


def test_unsaved_work_is_asked_about_as_the_layout_menu_asks(start):
    page, store = start
    page.evaluate("""() => { localStorage.setItem('ml.layout.autosave', '0'); localStorage.setItem('ml.chart.style', 'line') }""")   # a change not saved
    f = alerts_page(page)
    f.locator(f'tr[data-id="{aid(0)}"] td').nth(1).click()
    dlg = page.frame_locator('.ws-frame.on').locator('.lay-back')
    dlg.wait_for(timeout=30000)
    assert 'Discard the unsaved changes to “Daily work”?' in dlg.inner_text()
    dlg.get_by_role('button', name='Cancel').click()
    page.wait_for_timeout(800)
    assert page.evaluate(SHOWN)['layout'] == 'Daily work'
    # asked again: the changes go, the alert's layout opens
    page.locator('.ws-tab', has_text='Alerts').click()
    f.locator(f'tr[data-id="{aid(0)}"] td').nth(1).click()
    dlg.wait_for(timeout=10000)
    dlg.get_by_role('button', name='Discard changes').click()
    wait_shown(page, sym='BBRI', tf='W', layout='Swing')
    assert 'ml.chart.style' not in saved(store, DAILY)['state']


class _Can:
    def can(self, key):
        return True


@pytest.mark.parametrize('start', [True, False], indirect=True, ids=['with tabs', 'without tabs'])
def test_a_toast_opens_the_same_way(start):
    page, store = start
    page.locator('.side-nav .nav-terminal').click()
    wait_shown(page, layout='Daily work')
    first = page.evaluate(SHOWN)['sym']
    page.wait_for_timeout(800)                                          # the stream is open
    fire = lambda n, name: A.AlertStore(store, 'beta').apply({'firing_id': name, 'alert_id': aid(n), 'bar_time': '2026-11-13', 'values': {'close': 1}}, lambda k: _Can())
    # an alert without a layout, on the Terminal showing another ticker
    assert first != 'TLKM' and fire(2, 'f1') is not None
    page.locator('.edge-alert-toast', has_text='TLKM').get_by_role('button', name='Open chart').click(timeout=15000)
    wait_shown(page, sym='TLKM', tf='W', layout='Daily work')
    # one on a line in Swing
    assert fire(0, 'f2') is not None
    page.locator('.edge-alert-toast', has_text='BBRI').get_by_role('button', name='Open chart').click(timeout=15000)
    wait_shown(page, sym='BBRI', tf='W', layout='Swing')
    page.wait_for_timeout(1200)
    assert page.evaluate(SHOWN)['says'] == ''


LATE = '''() => { if (!/terminal-app/.test(location.pathname) || sessionStorage.getItem('__late') || !(localStorage.getItem('ml.layout.active') || '').includes('%s')) return;
    sessionStorage.setItem('__late', '1'); localStorage.setItem('ml.flow.cum', '1') }''' % SWING


@pytest.mark.parametrize('start', [False], indirect=True, ids=['without tabs'])
def test_a_setting_written_late_does_not_take_the_layout_away(start):
    """ERRORS M1119: the page the alert's layout was opened from, or the account's copy of a setting, writes one setting after the layout
    was stored and before the new page starts. The new page took that for a change of another device and read the layout again: the
    alert's timeframe was lost, and with no answer the layout itself (red at its first tries on the CI, 2026-12-24)"""
    page, store = start
    page.context.add_init_script(f'({LATE})()')
    page.locator('.side-nav .nav-terminal').click()
    wait_shown(page, layout='Daily work')
    page.wait_for_timeout(800)                                          # the stream is open
    seen = {'opened': False, 'again': 0}

    def swing(route):
        method = route.request.method
        seen['opened'] |= method == 'PATCH'
        if method == 'GET' and seen['opened']:                          # asked a second time: no answer
            seen['again'] += 1
            route.abort()
        else:
            route.continue_()
    page.route(f'**/api/v1/terminal/layouts/{SWING}', swing)
    assert A.AlertStore(store, 'beta').apply({'firing_id': 'f3', 'alert_id': aid(0), 'bar_time': '2026-11-13', 'values': {'close': 1}}, lambda k: _Can()) is not None
    page.locator('.edge-alert-toast', has_text='BBRI').get_by_role('button', name='Open chart').click(timeout=15000)
    wait_shown(page, sym='BBRI', tf='W', layout='Swing')
    assert page.evaluate("sessionStorage.getItem('__late')") == '1'     # the late write was there
    page.wait_for_timeout(4500)                                         # past the wait for an answer (FIRST_WAIT_MS) and the settling
    got = page.evaluate(SHOWN)
    assert (got['sym'], got['tf'], got['layout'], got['says']) == ('BBRI', 'W', 'Swing', '') and seen == {'opened': True, 'again': 0}, (got, seen)
    assert saved(store, SWING)['state'].get('ml.tf') == 'D'             # opening it changed nothing of it


RACE = '''(() => { const real = window.fetch.bind(window), set = Storage.prototype.setItem;
    let armed = false, put, stored; const sent = new Promise(r => { put = r }), taken = new Promise(r => { stored = r });
    Storage.prototype.setItem = function (k, v) { set.call(this, k, v); if (armed && k === 'ml.layout.active' && String(v).includes('SWING')) stored() };
    window.fetch = async (u, i) => { const m = i?.method || 'GET', s = String(u);
      if (window.top.__race && m === 'GET' && s.endsWith('layouts/SWING')) { armed = true; window.top.__race = false; document.querySelector('#styleGroup [data-style="line"]').click(); await sent; return real(u, i) }
      if (armed && m === 'PUT' && s.endsWith('layouts/DAILY')) { const r = await real(u, i), text = await r.text(); put(); await taken; window.top.__late = (window.top.__late || 0) + 1; return new Response(text, { status: r.status, headers: r.headers }) }
      return real(u, i) } })()'''.replace('SWING', SWING).replace('DAILY', DAILY)


@pytest.mark.parametrize('start', [False], indirect=True, ids=['without tabs'])
def test_a_save_that_answers_after_another_layout_was_opened_does_not_take_its_place(start):
    """ERRORS M1168: a change is saved into the open layout while an alert opens another one; the answer comes once the new layout is stored.
    It was written over it, so the page opened with the old layout or none (red now and then where the machine was slow)"""
    page, store = start
    page.locator('.side-nav .nav-terminal').click()
    wait_shown(page, layout='Daily work')
    page.wait_for_timeout(1500)
    terminal = page.frame(url=re.compile('/terminal-app/'))
    terminal.wait_for_function('() => window.marketLabLayouts && !window.marketLabLayouts.dirty()', timeout=20000)      # nothing of the page's own is on its way
    page.evaluate('window.__race = true')
    terminal.evaluate(RACE)
    assert A.AlertStore(store, 'beta').apply({'firing_id': 'f4', 'alert_id': aid(0), 'bar_time': '2026-11-13', 'values': {'close': 1}}, lambda k: _Can()) is not None
    page.locator('.edge-alert-toast', has_text='BBRI').get_by_role('button', name='Open chart').click(timeout=15000)
    wait_shown(page, sym='BBRI', tf='W', layout='Swing')
    assert page.evaluate('window.__late') == 1, 'the late answer came'
    assert saved(store, DAILY)['state']['ml.chart.style'] == 'line', 'and the change is in the layout it was made in'


@pytest.mark.parametrize('start', [True, False], indirect=True, ids=['with tabs', 'without tabs'])
def test_the_link_of_an_email_opens_the_alert_and_not_the_last_timeframe(start):
    """The audit of 2026-12-30 (ERRORS M1773): the button of an email and of a Telegram message (alerts.py chart_path)"""
    page, _ = start
    page.goto(page.url.split('/', 3)[0] + '//' + page.url.split('/')[2] + A.chart_path({'ticker': 'BBRI', 'alert_id': aid(0)}))
    wait_shown(page, sym='BBRI', tf='W', layout='Swing')


@pytest.mark.parametrize('start', [False], indirect=True, ids=['without tabs'])
def test_alerts_that_fire_together_are_all_told_and_a_browser_that_may_not_say_so(start):
    """The audit of 2026-12-30 (ERRORS M1774): of alerts that fired together one was shown, the others nowhere; a browser without leave was written down as sent"""
    page, store = start
    with store.connect() as c:
        owner = c.execute('SELECT owner_key FROM edge_bff.alerts LIMIT 1').fetchone()['owner_key']
        c.execute("UPDATE edge_bff.alerts SET notify = notify || '{\"toast\": false, \"browser\": true}'")
    fire = lambda n, name: A.AlertStore(store, 'beta').apply({'firing_id': name, 'alert_id': aid(n), 'bar_time': '2026-11-13', 'values': {'close': 1}}, lambda k: _Can())       # noqa: E731
    page.context.add_init_script("""window.__told = []; window.Notification = class { constructor(t, o) { window.__told.push([t, o.body]) } close() {} static requestPermission() { return Promise.resolve('granted') } static get permission() { return localStorage.getItem('__may') || 'default' } }""")
    page.reload()
    page.locator('.side-nav .nav-terminal').wait_for(timeout=20000)
    page.wait_for_timeout(1200)
    assert A.page_open(owner) and not A.may_notify(owner)
    fire(0, 'n0')
    with store.connect() as c:
        assert c.execute("SELECT sent FROM edge_bff.alert_events WHERE firing_id='n0'").fetchone()['sent'] == {'browser': 'no_permission'}
    page.evaluate("() => { localStorage.setItem('__may', 'granted'); dispatchEvent(new Event('focus')) }")                                   # allowed: the stream says so
    for _ in range(100):
        if A.may_notify(owner):
            break
        page.wait_for_timeout(100)
    assert A.may_notify(owner)
    for n in range(3):
        fire(n, f'n{n + 1}')
    page.wait_for_function('() => window.__told.length > 0', timeout=15000)
    page.wait_for_timeout(5600)
    told = page.evaluate('window.__told')
    assert len(told) <= 2 and sum(int(t.split()[0]) if t.endswith(' alerts') else 1 for t, _ in told) == 3, told          # each is told, in one notice or two
    fire(2, 'n9')
    page.wait_for_function("() => window.__told.at(-1)[0] === 'TLKM, 1W · plain'", timeout=8000)
