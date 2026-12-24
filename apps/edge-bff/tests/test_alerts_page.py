"""EXEC-TERMINAL-ALERTS A8: the Alerts page in the shell (apps/edge-bff/alerts -> static/alerts-app) and the shell's alert
notifications on every page: the tab in the rail after Leaderboard, its frame, the page's route and policy; and in the
browser, a firing written by edge-bff (AlertStore.apply, as the alert worker's exchange does) reaches the open shell
through GET /api/v1/alerts/stream as a toast that stays until closed, with the red dot on the Alerts tab; a muted one (out
of the schedule) shows nothing. Needs EDGE_TEST_POSTGRES_URL; the browser parts the built page and Chromium."""
import os
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from psycopg.types.json import Jsonb

from app import alerts as A
from app import main
from app.main import create_app
from conftest import FakeOrc
from test_watchlist_page import CHROMIUM, configured, login, signed_in_page

ROOT = Path(__file__).resolve().parents[1]
NOTIFY = {'toast': True, 'browser': False, 'email': False, 'sound': None}


def test_the_alerts_page_its_route_its_policy_and_the_shells_tab(settings, store):
    with TestClient(create_app(configured(settings), store, FakeOrc())) as c:
        login(c)
        assert c.get('/alerts').status_code == 200                       # the shell's document
        r = c.get('/alerts-app/')
        if (ROOT / 'static/alerts-app/index.html').exists() or main.ALERTS_APP.exists():
            assert r.status_code == 200 and "connect-src 'self'" in r.headers['content-security-policy'], r.headers
        session = c.get('/api/v1/auth/session').json()
        assert session['capabilities']['alerts'] is True
    shell = (ROOT / 'static/edge-app.js').read_text()
    assert '[EdgeLabels.alerts.nav, "alerts"]' in shell and 'src: "/alerts-app/"' in shell and '"/alerts":"alerts"' in shell
    assert 'new EventSource("/api/v1/alerts/stream"' in shell


def put_alert(store, owner):
    with store.connect() as c:
        row = c.execute('''INSERT INTO edge_bff.alerts(alert_id, owner_key, site, name, message, ticker, timeframe, conditions,
                trigger, notify, status) VALUES (%s,%s,'beta','INTQ breakout','{{ticker}} at {{close}}','INTQ','1D',%s,'bar',%s,'active')
                RETURNING alert_id''', ('a_' + '7' * 20, owner, Jsonb([{'kind': 'test', 'test': {'kind': 'value'}}]), Jsonb(NOTIFY))).fetchone()
    return row['alert_id']


@pytest.mark.skipif(not os.path.exists(CHROMIUM), reason='no Chromium')
def test_a_firing_reaches_the_open_shell_as_a_toast_with_the_red_dot(settings, store, monkeypatch):
    playwright = pytest.importorskip('playwright.sync_api')
    from test_screener import serve
    monkeypatch.setattr(A, 'STREAM_POLL', 0.2)
    local, stop = serve(configured(settings), store)
    try:
        with store.connect() as c:
            c.execute('DELETE FROM edge_bff.alert_events'); c.execute('DELETE FROM edge_bff.alerts')
        with playwright.sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=['--no-sandbox'])
            try:
                page = signed_in_page(browser, local)
                errors = []
                page.on('pageerror', lambda e: errors.append(str(e)))
                page.locator('.side-nav button.nav-alerts').wait_for()
                page.wait_for_timeout(1500)                                   # the stream is open
                with store.connect() as c:
                    owner = c.execute("SELECT owner_key FROM edge_bff.sessions ORDER BY created_at DESC LIMIT 1").fetchone()['owner_key']
                aid = put_alert(store, owner)
                s = A.AlertStore(store, 'beta')
                assert s.apply({'firing_id': 'f1', 'alert_id': aid, 'bar_time': '2026-12-17', 'values': {'close': 4580}}, lambda k: _Can()) is not None
                toast = page.locator('.edge-alert-toast', has_text='INTQ breakout')
                toast.wait_for(timeout=15000)
                assert 'INTQ at 4,580' in toast.inner_text()
                assert toast.locator('.eat-d').inner_text() == '1D bar of Thu 17 Dec · ~10 min delayed'          # ERRORS M847: the data's date
                if os.environ.get('EDGE_SHOT_DIR'):                       # the side-by-side with ALERTS_MOCKUP box 10 (KS-38)
                    toast.screenshot(path=os.path.join(os.environ['EDGE_SHOT_DIR'], 'toast.png'))
                page.locator('.side-nav button.nav-alerts.has-new').wait_for(timeout=5000)
                toast.locator('.eat-x').click()
                assert page.locator('.edge-alert-toast').count() == 0
                # out of the schedule: logged as muted, nothing shown
                with store.connect() as c:
                    c.execute('''INSERT INTO edge_bff.alert_settings(owner_key, settings) VALUES (%s, %s)
                        ON CONFLICT (owner_key) DO UPDATE SET settings = EXCLUDED.settings''',
                              (owner, Jsonb({'schedule': {'mode': 'custom', 'days': [1], 'from': '00:00', 'to': '00:01'}})))
                s.apply({'firing_id': 'f2', 'alert_id': aid, 'values': {'close': 4590}}, lambda k: _Can())
                page.wait_for_timeout(2500)
                assert page.locator('.edge-alert-toast').count() == 0
                assert errors == []
            finally:
                browser.close()
    finally:
        stop()


def test_the_shell_stream_comes_back_after_a_failed_answer_and_misses_nothing(settings, store, monkeypatch):
    """ERRORS D-04, D-06 (the 21-item check of 2026-12-17): a stream answer that fails (a 502 while edge-bff deploys) closes
    the EventSource; the shell opens it again, and a firing made while it was away comes as a toast (the stream named the
    newest firing at its start, so the tab reconnects from it)."""
    playwright = pytest.importorskip('playwright.sync_api')
    from test_screener import serve
    monkeypatch.setattr(A, 'STREAM_POLL', 0.2)
    monkeypatch.setattr(A, 'STREAM_SECONDS', 2)
    local, stop = serve(configured(settings), store)
    try:
        with store.connect() as c:
            c.execute('DELETE FROM edge_bff.alert_events'); c.execute('DELETE FROM edge_bff.alerts'); c.execute('DELETE FROM edge_bff.alert_settings')
        with playwright.sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=['--no-sandbox'])
            try:
                page = signed_in_page(browser, local)
                page.locator('.side-nav button.nav-alerts').wait_for()
                page.wait_for_timeout(1500)
                with store.connect() as c:
                    owner = c.execute("SELECT owner_key FROM edge_bff.sessions ORDER BY created_at DESC LIMIT 1").fetchone()['owner_key']
                aid = put_alert(store, owner)
                failed = []
                page.route('**/api/v1/alerts/stream*', lambda r: (failed.append(1), r.fulfill(status=502, body='bad gateway')))
                page.wait_for_timeout(4500)                                 # the stream ended and its reconnect was refused
                assert failed
                A.AlertStore(store, 'beta').apply({'firing_id': 'gap1', 'alert_id': aid, 'bar_time': '2026-12-17', 'values': {'close': 4600}},
                                                  lambda k: _Can())
                page.unroute('**/api/v1/alerts/stream*')
                page.locator('.edge-alert-toast', has_text='INTQ at 4,600').wait_for(timeout=20000)
            finally:
                browser.close()
    finally:
        stop()


class _Can:
    def can(self, key):
        return True

    def limit(self, key, default=None):
        return default


AUDIO_STUB = """(() => { window.__tones = [];
  class Node_ { connect(n) { return n } }
  class Osc extends Node_ { constructor() { super(); this.frequency = { setValueAtTime: f => { this.f = f } } } start() { window.__tones.push(this.f) } stop() {} }
  class Gain extends Node_ { constructor() { super(); this.gain = { setValueAtTime() {}, exponentialRampToValueAtTime() {} } } }
  window.AudioContext = class { constructor() { this.state = 'running'; this.currentTime = 0; this.destination = new Node_() } resume() { return Promise.resolve() }
    createOscillator() { return new Osc() } createGain() { return new Gain() } } })();"""


@pytest.mark.skipif(not os.path.exists(CHROMIUM), reason='no Chromium')
def test_a_sound_chosen_in_the_terminal_plays_in_the_shell(settings, store):
    """The user 2026-12-18 ("ketika saya klik pop, seharusnya ... browser mengeluarkan suara"): the alert dialog's sound,
    chosen or tried, is played by the shell (static/edge-app.js, the one player of the alerts' sounds): a Terminal frame
    asks it with an edge-alert-sound message. Each sound has its own tones (pop one triangle tone at 420 Hz); a message
    from a page that is not one of the shell's frames, or an unknown sound, plays nothing."""
    playwright = pytest.importorskip('playwright.sync_api')
    from test_screener import serve
    local, stop = serve(configured(settings), store)
    try:
        with playwright.sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=['--no-sandbox'])
            try:
                page = signed_in_page(browser, local)
                page.locator('.side-nav button.nav-alerts').wait_for()              # signed in
                page.add_init_script(AUDIO_STUB)
                page.goto(local.origin + '/terminal')
                page.locator('iframe.terminal-frame').first.wait_for(state='attached')
                page.wait_for_timeout(800)
                frame = next(f for f in page.frames if f.parent_frame is not None and '/terminal-app/' in f.url)
                for sound in ('pop', 'chime', 'nope'):
                    frame.evaluate("s => parent.postMessage({ type: 'edge-alert-sound', sound: s }, location.origin)", sound)
                page.wait_for_timeout(300)
                assert page.evaluate('window.__tones') == [420, 880, 1318.5]
                page.evaluate("postMessage({ type: 'edge-alert-sound', sound: 'pop' }, location.origin)")   # not a frame
                page.wait_for_timeout(200)
                assert page.evaluate('window.__tones') == [420, 880, 1318.5]
            finally:
                browser.close()
    finally:
        stop()


@pytest.mark.skipif(not os.path.exists(CHROMIUM), reason='no Chromium')
def test_ud468_a_browser_only_alert_on_the_tab_being_looked_at_shows_a_toast_and_the_notice(settings, store, monkeypatch):
    """UD468 (the user 2026-12-18: "468 a dan b jalankan"; check round r2 D-07): an alert that sends a browser notification
    and no toast, fired while the person looks at the EDGE tab, shows a toast there (A) and the browser notification as
    well (B); before, nothing showed on a tab being looked at, though the firing counted as sent."""
    playwright = pytest.importorskip('playwright.sync_api')
    from test_screener import serve
    monkeypatch.setattr(A, 'STREAM_POLL', 0.2)
    local, stop = serve(configured(settings), store)
    try:
        with store.connect() as c:
            c.execute('DELETE FROM edge_bff.alert_events'); c.execute('DELETE FROM edge_bff.alerts'); c.execute('DELETE FROM edge_bff.alert_settings')
        with playwright.sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=['--no-sandbox'])
            try:
                page = signed_in_page(browser, local)
                # a browser that has granted notifications, recording each one shown
                page.add_init_script('''window.__notes = []; window.Notification = class { static permission = "granted";
                    static requestPermission() { return Promise.resolve("granted") }
                    constructor(title, o) { window.__notes.push({ title, body: o && o.body }) } close() {} }''')
                page.locator('.side-nav button.nav-alerts').wait_for()
                page.reload()
                page.locator('.side-nav button.nav-alerts').wait_for()
                page.bring_to_front()
                page.wait_for_timeout(1500)                                   # the stream is open
                assert page.evaluate('!document.hidden && document.hasFocus()'), 'the tab is being looked at'
                with store.connect() as c:
                    owner = c.execute("SELECT owner_key FROM edge_bff.sessions ORDER BY created_at DESC LIMIT 1").fetchone()['owner_key']
                aid = put_alert(store, owner)
                with store.connect() as c:
                    c.execute('UPDATE edge_bff.alerts SET notify=%s WHERE alert_id=%s',
                              (Jsonb({'toast': False, 'browser': True, 'email': False, 'sound': None}), aid))
                s = A.AlertStore(store, 'beta')
                assert s.apply({'firing_id': 'b1', 'alert_id': aid, 'bar_time': '2026-12-17', 'values': {'close': 4580}}, lambda k: _Can()) is not None
                page.locator('.edge-alert-toast', has_text='INTQ breakout').wait_for(timeout=15000)          # A
                page.wait_for_function('window.__notes.length > 0', timeout=5000)                               # B
                notes = page.evaluate('window.__notes')
                assert len(notes) == 1 and 'INTQ' in notes[0]['title'] and 'INTQ at 4,580' in notes[0]['body']
                # an alert with toast and browser off shows neither (its Log row and the dot only)
                with store.connect() as c:
                    c.execute('UPDATE edge_bff.alerts SET notify=%s WHERE alert_id=%s',
                              (Jsonb({'toast': False, 'browser': False, 'email': False, 'sound': None}), aid))
                page.locator('.edge-alert-toast .eat-x').first.click()
                s.apply({'firing_id': 'b2', 'alert_id': aid, 'bar_time': '2026-12-18', 'values': {'close': 4590}}, lambda k: _Can())
                page.wait_for_timeout(2500)
                assert page.locator('.edge-alert-toast').count() == 0 and len(page.evaluate('window.__notes')) == 1
            finally:
                browser.close()
    finally:
        stop()


@pytest.mark.skipif(not os.path.exists(CHROMIUM), reason='no Chromium')
def test_ud467_a_held_flow_firing_shows_nothing_until_its_schedule_opens_then_toasts(settings, store, monkeypatch):
    """UD467 (the user 2026-12-19: "A: dikirim saat bursa buka keesokan harinya"): a firing that read the evening's broker
    data under Market hours is held (no toast in the open shell), and toasts when the alert loop sends it at the opening."""
    from datetime import datetime, timezone
    playwright = pytest.importorskip('playwright.sync_api')
    from test_screener import serve
    monkeypatch.setattr(A, 'STREAM_POLL', 0.2)
    local, stop = serve(configured(settings), store)
    try:
        with store.connect() as c:
            c.execute('DELETE FROM edge_bff.alert_events'); c.execute('DELETE FROM edge_bff.alerts'); c.execute('DELETE FROM edge_bff.alert_settings')
        with playwright.sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=['--no-sandbox'])
            try:
                page = signed_in_page(browser, local)
                page.locator('.side-nav button.nav-alerts').wait_for()
                page.wait_for_timeout(1500)                                   # the stream is open
                with store.connect() as c:
                    owner = c.execute("SELECT owner_key FROM edge_bff.sessions ORDER BY created_at DESC LIMIT 1").fetchone()['owner_key']
                    c.execute('''INSERT INTO edge_bff.alert_settings(owner_key, settings) VALUES (%s, %s)''',
                              (owner, Jsonb({'schedule': {'mode': 'market_hours'}})))
                aid = put_alert(store, owner)
                s = A.AlertStore(store, 'beta')
                evening = datetime(2026, 12, 11, 19, 5, tzinfo=A.WIB)        # a Friday evening: held to Monday 08:45
                assert s.apply({'firing_id': 'h1', 'alert_id': aid, 'data_date': '2026-12-11', 'values': {'close': 4580},
                                'detected_at': evening.timestamp() * 1000}, lambda k: _Can(), now=evening) is not None
                page.wait_for_timeout(2500)
                assert page.locator('.edge-alert-toast').count() == 0, 'held: nothing shown yet'
                # the schedule is open now (24/7 here, so the test does not hang on the clock it runs at): the loop sends it
                with store.connect() as c:
                    c.execute('UPDATE edge_bff.alert_settings SET settings=%s WHERE owner_key=%s', (Jsonb({'schedule': {'mode': '24/7'}}), owner))
                assert s.deliver_due(lambda k: _Can(), now=datetime.now(timezone.utc)) == 1
                toast = page.locator('.edge-alert-toast', has_text='INTQ breakout')
                toast.wait_for(timeout=15000)
                assert 'Broker data of Fri 11 Dec' in toast.locator('.eat-d').inner_text()
            finally:
                browser.close()
    finally:
        stop()


@pytest.mark.skipif(not os.path.exists(CHROMIUM), reason='no Chromium')
def test_the_log_marks_a_clicked_firing_read_and_mark_all_read_is_plainly_a_button(settings, store, monkeypatch):
    """The user 2026-12-19: "tulisan mark all read shud be somehow highlight that its a button" (ERRORS M1004) and "opsi juga
    untuk klik row alert ya maka otomatis akan mark alert as read": on the Alerts page's Log, Mark all read is drawn as a
    button (a border, as Export CSV), and a click on an unread firing marks that firing read (its dot, the "N new" count),
    the others staying unread."""
    playwright = pytest.importorskip('playwright.sync_api')
    built = ROOT / 'alerts/dist'
    if not (built / 'index.html').exists():
        pytest.skip('the Alerts page is not built (cd apps/edge-bff/alerts && npm run build)')
    monkeypatch.setattr(main, 'ALERTS_APP', built)
    monkeypatch.setattr(main, 'ALERTS_LAB_APP', ROOT / 'alerts/dist-lab')
    from test_screener import serve
    local, stop = serve(configured(settings), store)
    try:
        with store.connect() as c:
            c.execute('DELETE FROM edge_bff.alert_events'); c.execute('DELETE FROM edge_bff.alerts')
        with playwright.sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=['--no-sandbox'])
            try:
                page = signed_in_page(browser, local)
                page.locator('.side-nav button.nav-alerts').wait_for()
                with store.connect() as c:
                    owner = c.execute("SELECT owner_key FROM edge_bff.sessions ORDER BY created_at DESC LIMIT 1").fetchone()['owner_key']
                aid = put_alert(store, owner)
                s = A.AlertStore(store, 'beta')
                ids = [s.apply({'firing_id': f, 'alert_id': aid, 'bar_time': '2026-12-17', 'values': {'close': 4580}}, lambda k: _Can()) for f in ('g1', 'g2')]
                assert all(ids)
                errors = []
                page.on('pageerror', lambda e: errors.append(str(e)))
                page.goto(local.origin + '/alerts-app/')
                page.locator('[data-act="tab"][data-v="log"]').click()
                page.locator('tr[data-ev].unread').first.wait_for(timeout=15000)
                look = page.evaluate('''() => { const b = document.querySelector('[data-act="readall"]'), x = document.querySelector('a.btn[download]');
                    const cs = getComputedStyle(b), cx = getComputedStyle(x);
                    return { border: parseFloat(cs.borderTopWidth), color: cs.borderTopColor, same: cs.borderTopColor === cx.borderTopColor && cs.backgroundColor === cx.backgroundColor,
                             icon: !!b.querySelector('svg'), text: b.textContent.trim() } }''')
                assert look['border'] >= 1 and look['color'] not in ('rgba(0, 0, 0, 0)', 'transparent') and look['same'] and look['icon'] and look['text'] == 'Mark all read', look
                assert page.locator('.newn').inner_text() == '2 new'
                with page.expect_response(lambda r: r.url.endswith('/api/v1/alerts/log/read') and r.request.method == 'POST') as sent:
                    page.locator('tr[data-ev].unread').first.click()
                assert sent.value.ok and sent.value.request.post_data_json == {'ids': [sent.value.request.post_data_json['ids'][0]]}
                page.wait_for_function("() => document.querySelectorAll('tr[data-ev].unread').length === 1")
                assert page.locator('.newn').inner_text() == '1 new'
                with store.connect() as c:
                    read = c.execute('SELECT count(*) FILTER (WHERE read_at IS NOT NULL) AS r, count(*) AS n FROM edge_bff.alert_events WHERE owner_key=%s', (owner,)).fetchone()
                assert (read['r'], read['n']) == (1, 2)                           # the clicked firing only
                page.locator('[data-act="readall"]').click()
                page.wait_for_function("() => !document.querySelector('.newn') && !document.querySelector('tr[data-ev].unread')")
                assert errors == []
            finally:
                browser.close()
    finally:
        stop()
