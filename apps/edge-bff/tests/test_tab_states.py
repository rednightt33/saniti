"""EXEC-SYNC-15DES step 3 (the user 2026-12-15: the access table per kind of user; Backtest "Fully gone"; Leaderboard
"follow my table"): what a principal sees of a tab is the first of <tab>.view (open), <tab>.example (its example) and
<tab>.teaser (the rail entry and the lock page) it holds; holding none, the tab is absent for it (app/principal.py
tab_state, static/edge-client.js Edge.tabState; migrations 20261215_051 and 20261215_052).

The plans are read from the database, never listed here: the expectations are derived from each plan's own rows, so a
later plan or tab is covered without a change. Two decided cases are named, because they are the decisions themselves:
the Backtest after 20261215_052 and the Leaderboard's card."""
import contextlib
import dataclasses
import re
from pathlib import Path

import psycopg
import pytest
from fastapi.testclient import TestClient

from app import principal as principal_module, releases
from app.main import create_app
from app.principal import ABSENT, EXAMPLE, LOCKED, OPEN, tab_state
from conftest import FakeOrc, HELD_CHANGES, RIGHTS_CHANGES
from test_principal import db, make_user

MIGRATIONS = Path(__file__).resolve().parents[3] / 'database/migrations'
VISITOR = {'x-forwarded-for': '203.0.113.9'}


def live(settings):
    return dataclasses.replace(settings, site='live', multiuser=True, code_secret='c' * 40, mfa_key='m' * 40, orc_url='',
                               orc_key='', environment='local', guests_enabled=True)


def tabs(store):
    """Every tab with a page: the '<tab>.view' capabilities of the catalog."""
    return sorted(r['capability_key'].split('.')[0] for r in db(
        store, "SELECT capability_key FROM edge_bff.capabilities WHERE capability_key ~ '^[a-z][a-z0-9_]*[.]view$'"))


def plans(store):
    rows = db(store, 'SELECT plan_key, is_default, for_guests FROM edge_bff.plans ORDER BY plan_key')
    held = {}
    for r in db(store, "SELECT plan_key, capability_key FROM edge_bff.plan_capabilities WHERE value = 'true'::jsonb"):
        held.setdefault(r['plan_key'], set()).add(r['capability_key'])
    return [dict(r, held=held.get(r['plan_key'], set())) for r in rows]


def expected(plan, tab, site_live):
    """The rule, written a second time from the plan's rows alone."""
    everything = '*' in plan['held']
    served = not site_live or (releases.tab_stage(tab) != releases.LAB and tab not in principal_module.BETA_ONLY_PAGES)
    if served and (everything or f'{tab}.view' in plan['held']):
        return OPEN
    if served and f'{tab}.example' in plan['held']:
        return EXAMPLE
    shown = not site_live or releases.tab_stage(tab) != releases.LAB
    return LOCKED if shown and not everything and f'{tab}.teaser' in plan['held'] else ABSENT


def principals(app, store, c, guests=True):
    """The principal of each plan as this site serves it: the visitor's from the guest route (where the site has
    visitors), an account's by its owner."""
    out = {}
    for plan in plans(store):
        if plan['for_guests'] and not guests:
            continue
        if plan['for_guests']:
            body = c.get('/api/v1/auth/guest', headers=VISITOR)
            assert body.status_code == 200, body.text
            out[plan['plan_key']] = (plan, set(body.json()['access']['capabilities']))
            continue
        name = f"state_{plan['plan_key']}"
        if not db(store, 'SELECT 1 FROM edge_bff.users WHERE username=%s', name):
            user = make_user(store, name, 'a long enough password', everything=False)
            if not plan['is_default']:
                db(store, '''INSERT INTO edge_bff.subscriptions(user_id, plan_key, status, provider)
                    VALUES (%s, %s, 'active', 'test')''', user['user_id'], plan['plan_key'])
        owner = db(store, 'SELECT owner_key FROM edge_bff.users WHERE username=%s', name)[0]['owner_key']
        out[plan['plan_key']] = (plan, app.state.auth.owner_principal(owner))
    return out


def state_of(found, tab):
    """tab_state of a principal, or the same rule over the capability list a visitor is sent (the shell's reading)."""
    if isinstance(found, set):
        return OPEN if f'{tab}.view' in found else EXAMPLE if f'{tab}.example' in found else LOCKED if f'{tab}.teaser' in found else ABSENT
    return tab_state(found, tab)


@contextlib.contextmanager
def applied(database, names):
    """The migrations `names`, applied for one test and taken back by each file's own rollback block (so the block is
    run as written)."""
    def block(text):
        lines = text.splitlines()
        tail = lines[max(i for i, line in enumerate(lines) if line.strip() == 'COMMIT;') + 1:]
        start = next(i for i, line in enumerate(tail) if line.strip() == '-- BEGIN;')
        end = next(i for i, line in enumerate(tail) if line.strip() == '-- COMMIT;')
        return '\n'.join(line[3:] for line in tail[start + 1:end])
    texts = [(MIGRATIONS / name).read_text() for name in names]
    rows = 'SELECT plan_key, capability_key, value::text FROM edge_bff.plan_capabilities ORDER BY 1, 2'
    with psycopg.connect(database, autocommit=True) as c:
        before = c.execute(rows).fetchall()
        for text in texts:
            c.execute(text)
    try:
        yield
    finally:
        with psycopg.connect(database, autocommit=True) as c:
            for text in reversed(texts):
                c.execute(block(text))
            after = c.execute(rows).fetchall()
        assert after == before, 'the rollback blocks do not give the plan rows back as they were'


@pytest.fixture
def backtest_removed(database):
    """The rights changes the shared test database leaves out (conftest RIGHTS_CHANGES)."""
    with applied(database, RIGHTS_CHANGES):
        yield


@pytest.fixture
def next_stage(database):
    """The promotion's rights changes and then the held one (conftest HELD_CHANGES), as the order of the plan is."""
    with applied(database, RIGHTS_CHANGES + HELD_CHANGES):
        yield


def test_every_tab_with_a_view_has_a_teaser_and_a_teaser_is_held_only_where_nothing_else_is(store):
    """A released tab has its teaser flag. A lab tab (releases.json, CP53 B) is handed only to the holders of its view
    (auth.holds_lab_tab; no public shell file names it), so it has no lock page to show: its teaser is added at its
    release (LIVE_PROMOTION.md section 3), and no plan holds one before (ERRORS M852)."""
    keys = {r['capability_key']: r for r in db(store, 'SELECT capability_key, kind, means, display_name FROM edge_bff.capabilities')}
    lab = [tab for tab in tabs(store) if releases.tab_stage(tab) == releases.LAB]
    for tab in tabs(store):
        if tab in lab:
            # EXEC-CHART-PATTERNS CP53 B (the user 2026-12-17): a lab tab's rail entry is handed only to those holding it
            # (app/lab_tabs.py) and no public shell file names it, so there is no locked entry to show: its teaser comes
            # with its release, when the entry moves into the shell (LIVE_PROMOTION.md section 3; ERRORS M852 part 3,
            # M874, M894: pattern_scan, CI red on main 2ea6301c)
            continue
        row = keys.get(f'{tab}.teaser')
        assert row and row['kind'] == 'flag' and row['means'] and row['display_name'], tab
    for plan in plans(store):
        assert not {f'{tab}.teaser' for tab in lab} & plan['held'], (plan['plan_key'], 'a lab tab has no locked entry')
    for plan in plans(store):
        for key in (k for k in plan['held'] if k.endswith('.teaser')):
            tab = key.split('.')[0]
            # a tab whose example is a visitor's page alone keeps its card beside it, for the switch's way back (EXEC-VISITOR-LIVE, principal.set_visitor_view)
            other = {'*', f'{tab}.view'} | (set() if tab in principal_module.VISITOR_PAGES else {f'{tab}.example'})
            assert not plan['held'] & other, (plan['plan_key'], key)


@pytest.mark.parametrize('site_live', [True, False])
def test_each_plan_sees_of_each_tab_what_its_own_rows_say(settings, store, site_live):
    cfg = live(settings) if site_live else dataclasses.replace(live(settings), site='beta', guests_enabled=False)
    app = create_app(cfg, store, FakeOrc())
    with TestClient(app) as c:
        for key, (plan, found) in principals(app, store, c, guests=site_live).items():      # the beta has no visitor
            for tab in tabs(store):
                assert state_of(found, tab) == expected(plan, tab, site_live), (key, tab, site_live)


def test_the_leaderboards_card_is_for_the_visitor_and_the_default_plan_and_the_others_open_it(settings, store):
    """The user's table (2026-12-15) gave the card "Sign in" to a visitor and the upgrade box to Free; Paid and the admin, from whom it was hidden,
    open it since EXEC-LIVE-PARITY stage 3 (2026-12-27: "tidak ada yang disembunyikan semuanya 1:1"). Since EXEC-VISITOR-LIVE (2027-01-02) that is what the switch gives back (visitor_view off); on, both see the page with its names closed."""
    app = create_app(dataclasses.replace(live(settings), visitor_view=False), store, FakeOrc())
    with TestClient(app) as c:
        for key, (plan, found) in principals(app, store, c).items():
            want = LOCKED if plan['for_guests'] or plan['is_default'] else OPEN
            assert state_of(found, 'leaderboard') == want, key
        assert 'leaderboard' not in c.get('/api/v1/auth/config').json()['hidden_tabs']
        assert c.get('/api/v1/leaderboard/index', headers=VISITOR).status_code in (401, 404)
    principal_module.set_visitor_view(True)
    with TestClient(create_app(live(settings), store, FakeOrc())) as c:
        for key, (plan, found) in principals(c.app, store, c).items():
            assert state_of(found, 'leaderboard') == (EXAMPLE if plan['for_guests'] or plan['is_default'] else OPEN), key
        assert c.get('/api/v1/leaderboard/index', headers=VISITOR).status_code in (401, 404)


def test_star_is_never_read_as_a_teaser(settings, store):
    """The admin is shown no advertisement: on the live site a tab it cannot open there is absent, on the beta it opens."""
    app = create_app(live(settings), store, FakeOrc())
    with TestClient(app) as c:
        admin = next(found for plan, found in principals(app, store, c).values() if '*' in plan['held'])
    assert not [k for k in admin.capabilities if k.endswith('.teaser')]
    assert all(tab_state(admin, tab) in (OPEN, ABSENT) for tab in tabs(store))
    # the Backtest and the current Screener are pages of the beta only (EXEC-LIVE-PARITY stages 2 and 3)
    assert {tab_state(admin, t) for t in ('monitor', 'backtest', 'screener')} == {ABSENT} and tab_state(admin, 'leaderboard') == OPEN


def test_a_teaser_of_a_tab_the_release_file_does_not_list_is_never_held_on_the_live_site():
    assert principal_module.beta_only('monitor.teaser') and principal_module.beta_only('admin.teaser')
    assert principal_module.beta_only('nosuchtab.teaser')
    assert not principal_module.beta_only('leaderboard.teaser') and principal_module.beta_only('backtest.view')
    assert not principal_module.beta_only('corp_actions.teaser')


def test_after_the_rights_change_the_backtest_is_absent_for_everyone(settings, store, backtest_removed):
    """The user, 2026-12-15: "Remove kecuali tuk admin."; "Fully gone"; and 2026-12-27: "edgefinance.id tidak ada backtest", the admin too."""
    app = create_app(live(settings), store, FakeOrc())
    with TestClient(app) as c:
        seen = principals(app, store, c)
        assert len(seen) >= 4
        for key, (plan, found) in seen.items():
            assert state_of(found, 'backtest') == ABSENT, key
            # and nothing else moved: every other tab is what the plan's rows say
            for tab in tabs(store):
                assert state_of(found, tab) == expected(plan, tab, True), (key, tab)
        # the site has none of it: the example's files and the page's routes
        assert c.get('/api/v1/examples/backtest/index', headers=VISITOR).status_code == 404
    assert not db(store, "SELECT 1 FROM edge_bff.plan_capabilities WHERE capability_key LIKE 'backtest.%%'")
    assert db(store, "SELECT count(*) AS n FROM edge_bff.capabilities WHERE capability_key LIKE 'backtest.%%'")[0]['n'] >= 4


def test_after_the_rights_change_the_default_plan_reads_intraday_bars_and_the_visitor_does_not(settings, store, backtest_removed):
    """The user, 2026-12-15 (the access table: Free "boleh pilih timeframe", "INtraday juga."; a visitor one daily
    chart, "Ok A saja."): 20261215_053. The plans are found by their flags; what terminal-api is sent is what the plan
    rows say (terminal_access.capabilities), with the plan's own history window kept (terminal-api cuts the bars to it)."""
    from app import terminal_access
    rows = db(store, """SELECT p.plan_key, p.is_default, p.for_guests, c.value FROM edge_bff.plans p
        JOIN edge_bff.plan_capabilities c USING (plan_key) WHERE c.capability_key = 'terminal.dataset'""")
    default = [r for r in rows if r['is_default']]
    # terminal-api's data sets (the hourly candle, live_hourly, is edge-bff's own since its release: 20261216_050)
    served = set(terminal_access.DATASET_IDS)
    assert len(default) == 1 and set(default[0]['value']['ids']) & served == {'price', 'intraday', 'broker_closed'}
    assert 'live' not in default[0]['value']['ids']
    assert all('intraday' not in (r['value'].get('ids') or []) for r in rows if r['for_guests'] and not r['is_default'])
    app = create_app(live(settings), store, FakeOrc())
    with TestClient(app) as c:
        for key, (plan, found) in principals(app, store, c).items():
            if isinstance(found, set):
                continue                                             # the visitor: read from its plan row above
            sent = terminal_access.capabilities(found)
            if plan['is_default']:
                # since EXEC-VISITOR-LIVE (the user 2027-01-01: Free presses D, W and M) the closed broker data comes with the daily candles alone; its switch gives the intraday bars back
                assert sent['datasets'] == ['price', 'broker_closed']
                terminal_access.set_visitor_view(False)
                try:
                    sent = terminal_access.capabilities(found)
                finally:
                    terminal_access.set_visitor_view(True)
                assert sent['datasets'] == ['price', 'intraday'] and sent['history_days'] == found.limit('terminal.history_days')
                assert sent['history_days'] is not None                # the window stays: the bars are cut to it
                # a timeframe is asked through /bundle; edge-bff no longer refuses it first
                body = terminal_access.check(found, 'POST', 'bundle', {}, b'{"ticker":"%s","datasets":["price"],"timeframe":"5m"}'
                                             % found.limit('terminal.tickers')[0].encode())
                assert b'"timeframe":"5m"' in body


def test_the_held_next_stage_opens_broker_data_for_the_visitor_and_the_default_plan_and_nothing_else(settings, store, next_stage):
    """The user, 2026-12-15: "Tampil dengan data broker BBCA"; "Sampai saya kasih go nanti" (20261215_054, held). The
    plans are found by their flags; the tickers and the history window stay the plan's own, corporate actions stay
    locked, and what terminal-api is sent is what the rows say."""
    from app import terminal_access
    rows = db(store, """SELECT p.plan_key, p.is_default, p.for_guests, c.value FROM edge_bff.plans p
        JOIN edge_bff.plan_capabilities c USING (plan_key) WHERE c.capability_key = 'terminal.dataset'""")
    opened = [r for r in rows if r['is_default'] or r['for_guests']]
    assert len(opened) >= 2
    assert all('broker' in r['value']['ids'] and 'events' not in r['value']['ids'] for r in opened), opened
    app = create_app(live(settings), store, FakeOrc())
    with TestClient(app) as c:
        for key, (plan, found) in principals(app, store, c).items():
            if isinstance(found, set) or not plan['is_default']:
                continue
            sent = terminal_access.capabilities(found)
            assert 'broker' in sent['datasets'] and 'events' not in sent['datasets'] and sent['history_days'] is not None
            ticker = found.limit('terminal.tickers')[0]
            terminal_access.check(found, 'GET', f'cut/{ticker}/broker', {}, None)        # no longer refused first
            with pytest.raises(Exception):
                terminal_access.check(found, 'GET', f'cut/{ticker}/events', {}, None)


def test_without_the_held_stage_broker_data_stays_locked(store, backtest_removed):
    rows = db(store, """SELECT c.value FROM edge_bff.plans p JOIN edge_bff.plan_capabilities c USING (plan_key)
        WHERE c.capability_key = 'terminal.dataset' AND (p.is_default OR p.for_guests)""")
    assert rows and all('broker' not in r['value']['ids'] for r in rows)


def test_the_rights_change_refuses_a_second_run(database, next_stage):
    with psycopg.connect(database, autocommit=True) as c:
        for name in RIGHTS_CHANGES + HELD_CHANGES:
            with pytest.raises(psycopg.errors.RaiseException, match='ran already'):
                c.execute((MIGRATIONS / name).read_text())
            c.execute('ROLLBACK')                                    # the file's own BEGIN, left open by the refusal


def test_the_teaser_migration_refuses_a_second_run(database):
    with psycopg.connect(database, autocommit=True) as c:
        with pytest.raises(psycopg.errors.RaiseException, match='ran already'):
            c.execute((MIGRATIONS / '20261215_051_edge_bff_tab_teasers.sql').read_text())


def test_the_shell_reads_the_same_rule():
    """static/edge-client.js Edge.tabState is the rule the page applies to the access it is sent: the three keys in this
    order, and the rail (static/edge-app.js navShown) and both page choices read it."""
    client = (Path(__file__).resolve().parents[1] / 'static/edge-client.js').read_text()
    body = client[client.index('tabState: tab =>'):client.index('async visitorAccess()')]
    order = [body.index(key) for key in ('.view`', '.example`', '.teaser`')]
    assert order == sorted(order) and "'absent'" in body and "'locked'" in body
    shell = (Path(__file__).resolve().parents[1] / 'static/edge-app.js').read_text()
    assert re.search(r'const navShown = \(\[, r\]\) => Edge\.tabState\(r\) !== "absent"', shell)
    assert shell.count('Edge.tabState(') >= 5


def test_the_hourly_release_gives_visitors_and_free_the_hourly_candle_and_nobody_the_10_minute_data(store, next_stage):
    """SY1b and SY13 B (the user 2026-12-16: "tapi free OK hanya per jam juga"; "bukan live, data kita saat ini maks
    hanya delay 10 menit"): 20261216_050 gives the visitor's plan and the default plan live_hourly beside what they
    held, and neither the 10-minute data (live); a plan holding every data set ({"all": true}) is not changed."""
    rows = db(store, """SELECT p.plan_key, p.is_default, p.for_guests, c.value FROM edge_bff.plans p
        JOIN edge_bff.plan_capabilities c USING (plan_key) WHERE c.capability_key = 'terminal.dataset' ORDER BY 1""")
    limited = [r for r in rows if r['is_default'] or r['for_guests']]
    assert len(limited) == 2
    assert all('live_hourly' in r['value']['ids'] and 'price' in r['value']['ids'] and 'live' not in r['value']['ids']
               for r in limited), limited
    assert all(r['value'] == {'all': True} for r in rows if not (r['is_default'] or r['for_guests'])), rows
