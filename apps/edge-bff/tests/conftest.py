import json
import os
import re
from pathlib import Path
import uuid
from urllib.parse import urlsplit,urlunsplit
import psycopg
import pytest
from app.config import Settings
from app.security import password_verifier
from app.store import Store

# the rail's last entries for the admin on the beta: every tab at the lab stage, in the catalogue's order (ERRORS M1197: two
# tests that named them one by one turned red with each new lab tab)
LAB_TABS=[t['label'] for t in json.loads((Path(__file__).resolve().parents[1]/'catalog/lab_tabs.json').read_text())['tabs']]

def pytest_configure(config):
    # AGENTS.md "Generated files": .github/workflows/generated-files.yml runs the tests with this mark
    config.addinivalue_line('markers', 'generated_file: a generated file equals what its generator writes now')
    config.addinivalue_line('markers', 'engine_rule: a page is offered only where its engine has an address (principal.engineless_pages), as on a real site')
    if browser_reruns() and not config.pluginmanager.hasplugin('rerunfailures'):
        raise pytest.UsageError('EDGE_TEST_BROWSER_RERUNS needs pytest-rerunfailures (requirements-dev.txt)')

# TEMPORARY (ERRORS M510; the user 2026-11-20, "1 A"): on GitHub's runner a few browser tests of the Monitor page fail,
# a different set each run, while every local run passes them (also with the page's CPU slowed six times). With
# EDGE_TEST_BROWSER_RERUNS=N, set only in .github/workflows/backend-tests.yml, a test that opens a browser (its own body
# or a fixture it uses starts Playwright) runs again up to N times after a failure, and pytest-rerunfailures prints
# every rerun ("R", "rerun" in the summary). Unset, as in every local run, nothing is rerun. It does not cover a test
# that fails every time (that stays red) and it can hide a fault that shows only sometimes, which is why the root cause
# is being found (M510) and this goes with its fix.
def browser_reruns():
    value=os.environ.get('EDGE_TEST_BROWSER_RERUNS','').strip()
    if not value:
        return 0
    if not value.isdigit() or not 1 <= int(value) <= 3:
        raise pytest.UsageError('EDGE_TEST_BROWSER_RERUNS is a whole number from 1 to 3')
    return int(value)

_SOURCES={}
def _starts_browser(func):
    if func not in _SOURCES:
        try:
            import inspect
            _SOURCES[func]='sync_playwright' in inspect.getsource(func)
        except (OSError,TypeError):
            _SOURCES[func]=False
    return _SOURCES[func]

def opens_browser(item):
    if _starts_browser(getattr(item,'function',None)):
        return True
    defs=getattr(getattr(item,'_fixtureinfo',None),'name2fixturedefs',{})
    return any(_starts_browser(d.func) for name in item.fixturenames for d in defs.get(name,()))

# ERRORS M1121: the whole suite took 51 minutes of the CI job's 60, so a slow runner ended it unfinished (6ff7ab535 on main). The
# workflow runs it as several jobs at once, each with EDGE_TEST_SHARD=k/n: the k-th of every n test files by name (whole files, so
# what a file's tests share stays together). Every file is in exactly one part, a new one too; unset, as in a local run, all run.
def shard_of(value):
    if not value:
        return None
    m=re.fullmatch(r'([1-9]\d?)/([1-9]\d?)',value)
    if not m or int(m[1])>int(m[2]):
        raise pytest.UsageError('EDGE_TEST_SHARD is k/n: the part k of n, for example 1/2')
    return int(m[1]),int(m[2])

def in_shard(files, shard):
    k,n=shard
    return {f for i,f in enumerate(sorted(set(files))) if i%n==k-1}

def pytest_collection_modifyitems(config, items):
    shard=shard_of(os.environ.get('EDGE_TEST_SHARD','').strip())
    if shard:
        # by the files there are, not the ones collected: a part never depends on what else was asked for. A file that is not one of
        # this folder's (a test that runs pytest on a file of its own, with this conftest) belongs to every part
        here=Path(__file__).parent
        files={p.name for p in here.glob('test_*.py')}
        others=files-in_shard(files,shard)
        left=[item for item in items if Path(str(item.fspath)).parent==here and Path(str(item.fspath)).name in others]
        if left:
            gone=set(map(id,left))
            config.hook.pytest_deselected(items=left)
            items[:]=[item for item in items if id(item) not in gone]
    reruns=browser_reruns()
    if not reruns:
        return
    marked=[item for item in items if opens_browser(item)]
    for item in marked:
        item.add_marker(pytest.mark.flaky(reruns=reruns))
    config._edge_browser_reruns=(len(marked),reruns)

# ERRORS M774: a test that leaves itself out at run time (pytest.skip in its body or in a fixture: a page that is not
# built, no node, no Chromium, no database) was not run, and "skipped" reads like "nothing wrong". Where the environment
# says it holds everything (EDGE_TEST_REQUIRE_NODE=1: CI's edge-bff job, and an author checking the tests of a change),
# such a test fails with its own reason. A skip set by a mark (skip, skipif: a measurement run by hand) stays a skip.
def unmet_skip(required, skipped, marked):
    return bool(required and skipped and not marked)

@pytest.hookimpl(hookwrapper=True)
def pytest_runtest_makereport(item, call):
    outcome=yield
    report=outcome.get_result()
    skipped=report.skipped and call.excinfo is not None and call.excinfo.errisinstance(pytest.skip.Exception)
    marked=any(item.iter_markers('skip')) or any(item.iter_markers('skipif'))
    if unmet_skip(os.environ.get('EDGE_TEST_REQUIRE_NODE')=='1', skipped, marked):
        report.outcome='failed'
        report.longrepr=(f'{call.excinfo.value} (EDGE_TEST_REQUIRE_NODE=1: a test that leaves itself out was not run; '
                         'build or install what it names, then run it)')

def pytest_report_collectionfinish(config, start_path, items):
    if getattr(config,'_edge_browser_reruns',None):
        n,reruns=config._edge_browser_reruns
        return f'TEMPORARY (ERRORS M510): {n} browser tests may run again up to {reruns} times after a failure'

CODE_RULE_MIGRATION=Path(__file__).resolve().parents[3]/'database/migrations/20261225_031_edge_bff_drawings_instrument_code.sql'
CODE_RULE_TABLES={'edge_bff.terminal_drawings':'terminal_drawings_ticker_check','edge_bff.terminal_layout_drawings':'terminal_layout_drawings_ticker_check'}
def widen_ticker_checks(conn):
    """Migration 20261225_031's ticker check on a drawings table that has the IDX-only one again: that table's own
    statements of the file (the file itself refuses a run unless both tables have the old check)."""
    body=CODE_RULE_MIGRATION.read_text().split('COMMIT;')[0]
    for table,name in CODE_RULE_TABLES.items():
        old=conn.execute("SELECT 1 FROM pg_constraint WHERE conrelid=to_regclass(%s) AND conname=%s AND pg_get_constraintdef(oid)='CHECK ((ticker ~ ''^[A-Z0-9]{1,12}$''::text))'",(table,name)).fetchone()
        if old:
            for statement in body.split(';'):
                if f'ALTER TABLE {table} ' in statement or f' ON {table} IS' in statement: conn.execute(statement)

@pytest.fixture(autouse=True)
def _migrated_ticker_checks(request):
    """The database is one for the whole run, and a test that rebuilds a drawings table from its first migration
    (test_drawings, test_layout_drawings) leaves it with the older ticker check. The tests after it read the migrated
    schema: the check of 20261225_031 is put back after every test that used the database."""
    yield
    if 'database' in request.fixturenames:
        with psycopg.connect(request.getfixturevalue('database'),autocommit=True) as c: widen_ticker_checks(c)

@pytest.fixture(scope='session')
def database():
    """Every edge_bff migration but RIGHTS_CHANGES (below)."""
    admin=os.environ.get('EDGE_TEST_POSTGRES_URL','')
    if not admin: pytest.skip('EDGE_TEST_POSTGRES_URL requires a disposable Postgres')
    name='edge_test_'+uuid.uuid4().hex[:12];p=urlsplit(admin);url=urlunsplit((p.scheme,p.netloc,'/'+name,p.query,p.fragment))
    with psycopg.connect(admin,autocommit=True) as c:c.execute(f'CREATE DATABASE "{name}"')
    try:
        with psycopg.connect(url,autocommit=True) as c:
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261008_002_create_edge_bff.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261012_008_edge_bff_conversation_hidden.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261024_002_edge_bff_conversation_branch.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261026_005_edge_bff_backtest.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261027_005_edge_bff_backtest_error_comment.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261028_001_edge_bff_screener.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261106_001_edge_bff_terminal_layouts.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261106_002_edge_bff_indicator_presets.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261107_001_edge_bff_terminal_drawings.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261116_001_edge_bff_watchlist_lists.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261116_002_edge_bff_accounts_auth_throttle.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261116_003_edge_bff_accounts_users.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261117_001_edge_bff_accounts_registration.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261117_002_edge_bff_accounts_registration_binding.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261117_003_edge_bff_accounts_catalog.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261117_004_edge_bff_catalog_phase3a.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261118_001_edge_bff_item_families_from_terminal.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261118_002_edge_bff_terminal_quota.sql').read_text())
            # the auth fix round of the re-check (verification/edge_multiuser/fix_round/auth.md)
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261119_010_edge_bff_password_identity.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261119_011_edge_bff_mfa_pending_enrolment.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261119_012_edge_bff_email_outbox_purge.sql').read_text())
            # EXEC-MU-ACCOUNTS beta/live fix round (track site): the queues' site, the seed's mark, the account indexes
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261119_020_edge_bff_jobs_site.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261119_021_edge_bff_backtest_jobs_site.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261119_022_edge_bff_seed_verifier_mark.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261119_023_edge_bff_account_reference_indexes.sql').read_text())
            # the plans fix round (verification/edge_multiuser/fix_round/plans.md, re-check R1-36, the user's "2a")
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261119_030_edge_bff_plan_data_scope.sql').read_text())
            # the records fix round (verification/edge_multiuser/fix_round/records.md, re-check R1-41..R1-46)
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261119_040_edge_bff_audit_ids_and_catalog_trace.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261119_050_edge_bff_capability_domains.sql').read_text())
            # the guest fix round (verification/edge_multiuser/fix_round/guest.md): the guest plan and the test-account mark
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261119_070_edge_bff_guest_plan_and_test_accounts.sql').read_text())
            # the 3c check's fixes: the scope of the ceiling of every visitor together (EDGE_GUEST_CALLS_PER_HOUR)
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261119_071_edge_bff_guest_total_scope.sql').read_text())
            # the A2 fix (ERRORS M517): a reset code bound to the browser that asked for it
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261120_001_edge_bff_reset_code_browser.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261120_002_edge_bff_registration_client.sql').read_text())
            # 3e, the example mode (ERRORS M527): the example files and the guest plan's example flags
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261121_001_edge_bff_example_files.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261121_002_edge_bff_guest_examples.sql').read_text())
            # Phase 4, the contact-support panel: support.send, the tickets and their images
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261122_001_edge_bff_support.sql').read_text())
            # step 7, the payment shell: the orders, their events and subscriptions.provider 'midtrans'
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261123_001_edge_bff_payments.sql').read_text())
            # EXEC-SECTOR-ANALYSIS S3: the Sector Analysis tab's sector.view (paid) and sector.example (free, guest)
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261126_050_edge_bff_sector_capabilities.sql').read_text())
            # EXEC-CORP-ACTION F4: the Corporate Actions tab's corp_actions.view (no plan holds it: the admin only, UD97)
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261130_050_edge_bff_corp_actions_capability.sql').read_text())
            # the live promotion of 2026-12-05 (UD106/UD115): the paid plan holds corp_actions.view
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261205_050_edge_bff_corp_actions_paid.sql').read_text())
            # EXEC-BROKER-PNL P4: broker_pnl.view and the beta's broker_pnl_lab.custom (no plan holds either: the admin only)
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261206_050_edge_bff_broker_pnl_capability.sql').read_text())
            # EXEC-LEADERBOARD: leaderboard.view (no plan holds it; a beta-only page, principal.BETA_ONLY_PAGES)
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261207_050_edge_bff_leaderboard_capability.sql').read_text())
            # EXEC-MULTI-TIMEFRAME: the items families backtest.timeframe and screener.timeframe (no plan holds either)
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261207_051_edge_bff_timeframe_capability.sql').read_text())
            # EXEC-MULTI-TIMEFRAME UD179 B: the limits screener.max_timeframes and backtest.max_timeframes (no plan row)
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261210_050_edge_bff_timeframe_limits.sql').read_text())
            # EXEC-TERMINAL-MULTICHART step 1.5: a layout's grid (terminal_layouts.grid)
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261214_003_edge_bff_terminal_layouts_grid.sql').read_text())
            # EXEC-SYNC-15DES: the admins' notices of account events (a registration, the day's registrations)
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261215_050_edge_bff_admin_notices.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261215_051_edge_bff_tab_teasers.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261215_055_edge_bff_terminal_multichart.sql').read_text())
            # EXEC-SYNC-15DES SY15 ("Opsi A"): the live-price streams an account holds, a right of the plan
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261216_051_edge_bff_live_streams.sql').read_text())
            # SY18 (the user 2026-12-17: "Akan dijalankan nanti bersamaan perbaikan tsb."): the hourly candle for visitors and
            # Free with the release of live_hourly, applied after 051 as on dev
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261216_050_edge_bff_live_hourly_release.sql').read_text())
            # EXEC-TERMINAL-ALERTS A3: the alerts, their log and settings; the alerts as a right of the plan (UD324, UD336)
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261217_010_edge_bff_alerts.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261217_011_edge_bff_alert_rights.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261217_013_edge_bff_alerts_tab.sql').read_text())   # A8: the Alerts tab
            # EXEC-CHART-PATTERNS CP56, CP57: Pattern Scan's stored results and the port's events
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261217_020_edge_bff_pattern_scan.sql').read_text())
            # EXEC-CHART-PATTERNS CP58 A: the Pattern Scan tab's capability, held by no plan
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261217_021_edge_bff_pattern_scan_capability.sql').read_text())
            # EXEC-CHART-PATTERNS PS-R3, CP63: the 15m timeframe in the stored results and the port's events
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261218_020_edge_bff_pattern_scan_15m.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261226_010_edge_bff_pattern_scan_candles.sql').read_text())
            # EXEC-ALERT-LINE-GAP UD465: the line alerts within the alerts held (5 of 25)
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261218_030_edge_bff_line_alerts.sql').read_text())
            # UD467 (check round r2 D-03): a firing held until the owner's schedule opens
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261219_010_edge_bff_alert_deliver_at.sql').read_text())
            # EXEC-REFINE-17DEC RF36 (UD500 A): the drawings per layout, the layouts' drawings_inherit
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261219_020_edge_bff_terminal_layout_drawings.sql').read_text())
            # EXEC-ALERT-TELEGRAM (UD543, UD544): an account's Telegram chat, its link codes and the messages to send
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261223_010_edge_bff_alert_telegram.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261230_010_edge_bff_alerts_instrument_code.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261225_031_edge_bff_drawings_instrument_code.sql').read_text())
            # EXEC-SCREENER-SIMPLE stage 3: the new Screener tab's capability
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261226_010_edge_bff_screener2_capability.sql').read_text())
            # EXEC-SCREENER-SIMPLE UD929: the AI Screener tab's capability, held by no plan
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261227_020_edge_bff_ai_screener_capability.sql').read_text())
            # EXEC-LIVE-PARITY stage 2: what a plan may do on the new Screener, and its rows
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261227_060_edge_bff_screener2_rights.sql').read_text())
            # EXEC-LIVE-PARITY stage 3: the paid plan opens the Leaderboard, Broker P&L and Pattern Scan
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261227_070_edge_bff_paid_opens_every_page.sql').read_text())
            # EXEC-SCREENER-SIMPLE UD938: the AI Screener's search history
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261227_080_edge_bff_ai_screener_history.sql').read_text())
            # EXEC-LIVE-PARITY UD954: the paid plan's data limits, 1500 files an hour and 2000 MB a day (ERRORS M1508)
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261227_090_edge_bff_paid_data_limits.sql').read_text())
            # EXEC-STRATEGY-ENGINE S1: the Strategy Monitor's tables and its tab's capability, held by no plan
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261227_100_edge_bff_strategy.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261227_120_edge_bff_strategy_watch.sql').read_text())
            # EXEC-STRATEGY-ENGINE UD1120: the strategies of the AI traders on the Setups table. Of their journal (schema ai_trader) only what the view reads stands here
            c.execute('''CREATE SCHEMA ai_trader; CREATE TABLE ai_trader.strategy (strategy_id bigint PRIMARY KEY, trader text NOT NULL, name text NOT NULL, version integer NOT NULL, status text NOT NULL, entry jsonb, hold_hours double precision, UNIQUE (trader, name, version));
                CREATE TABLE ai_trader.replay (strategy_id bigint PRIMARY KEY REFERENCES ai_trader.strategy, counted_at timestamptz, figures jsonb)''')
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261231_150_edge_bff_strategy_added.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20261231_170_edge_bff_strategy_skip_reasons.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20270101_120_edge_bff_strategy_own.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20270102_140_edge_bff_strategy_past.sql').read_text())
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20270102_150_edge_bff_strategy_moves.sql').read_text())
            # EXEC-VISITOR-LIVE: five tabs' pages with closed names, and the Terminal's closed broker data, for visitors and Free
            c.execute((Path(__file__).resolve().parents[3]/'database/migrations/20270103_010_edge_bff_visitor_pages.sql').read_text())
            c.execute('CREATE TABLE public.market_private(secret text)')
        yield url
    finally:
        with psycopg.connect(admin,autocommit=True) as c:
            c.execute(f'DROP DATABASE "{name}" WITH (FORCE)');c.execute('DROP ROLE edge_bff_runtime')

PLAN_ROWS = """SELECT 'plan' AS kind, plan_key AS a, '' AS b, concat(is_default, for_guests) AS c FROM edge_bff.plans
    UNION ALL SELECT 'capability', capability_key, '', kind FROM edge_bff.capabilities
    UNION ALL SELECT 'right', plan_key, capability_key, value::text FROM edge_bff.plan_capabilities ORDER BY 1, 2, 3"""


@pytest.fixture(autouse=True)
def plan_rows_kept(request):
    """ERRORS M772: the plans, the capabilities and each plan's rights are one shared state of the session's database,
    and tests read them as "what the migrations leave" (the snapshot of ACCESS_MATRIX.md, the tab states). A test that
    changes them gives them back as it found them; this fails the test that does not, by name, instead of a later
    test in another file."""
    if 'database' not in request.fixturenames:
        yield
        return
    url = request.getfixturevalue('database')
    with psycopg.connect(url, autocommit=True) as c:
        before = c.execute(PLAN_ROWS).fetchall()
    yield
    with psycopg.connect(url, autocommit=True) as c:
        after = c.execute(PLAN_ROWS).fetchall()
    if after != before:
        gone, new = sorted(set(before) - set(after)), sorted(set(after) - set(before))
        pytest.fail(f'this test left the plan rows changed (kind, plan or key, capability, value): removed or replaced '
                    f'{gone[:8]}, added {new[:8]}. Give back exactly the rows the test changed (never a DELETE by a '
                    'pattern that also takes rows it did not add).', pytrace=False)


@pytest.fixture(autouse=True)
def visitor_view_on():
    """EXEC-VISITOR-LIVE: the site's switch is the process's (main.create_app sets it from the settings), so a test that made a site with it off gives it back. The browser tests of the boxes and examples before 2027-01-02 run with it off: what they
    hold is the way back (EDGE_VISITOR_VIEW=old); what stands now is held by tests/test_visitor.py and tests/test_visitor_gate_browser.py."""
    yield
    from app import principal, terminal_access
    principal.set_visitor_view(True)
    terminal_access.set_visitor_view(True)


@pytest.fixture
def store(database):
    # EXEC-SCREENER (migration 20261028_001): with the saved screener items and the watchlist; EXEC-MU-ACCOUNTS: and the
    # sign-in throttle, so one test's wrong passwords never limit another's sign-in
    # ERRORS M1886: every table that holds a person's rows (owner_key or user_id) as well, read from the schema: a table a later migration adds is
    # emptied with no line here. Until then what test_alerts_page.py left failed a test of another file, once the parts of CI's run were dealt anew
    with psycopg.connect(database) as c:
        named='edge_bff.sessions,edge_bff.jobs,edge_bff.conversation_ui,edge_bff.screener_items,edge_bff.ai_screener_history,edge_bff.strategy_engine,edge_bff.strategy_trades,edge_bff.strategy_settings,edge_bff.watchlist_items,edge_bff.watchlist_lists,edge_bff.terminal_layouts,edge_bff.indicator_presets,edge_bff.terminal_drawings,edge_bff.auth_throttle,edge_bff.users,edge_bff.user_preferences,edge_bff.email_outbox,edge_bff.email_suppression,edge_bff.email_hook_events,edge_bff.admin_audit,edge_bff.payment_events,edge_bff.payment_orders'.split(',')
        owned=[f"edge_bff.{r[0]}" for r in c.execute("SELECT DISTINCT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attribute a ON a.attrelid=c.oid WHERE n.nspname='edge_bff' AND c.relkind='r' AND (a.attname IN ('owner_key','user_id') AND NOT a.attisdropped OR c.relname LIKE 'strategy\\_%')")]      # and each of the Strategy Monitor, which hold no person (ERRORS M2097)
        c.execute('TRUNCATE '+','.join(sorted({*named,*owned}))+' CASCADE')  # admin_audit by name: 20261119_040 dropped its foreign keys to users, so the cascade no longer reaches it
    s = RoleStore(database, APP_ROLE) if APP_ROLE else Store(database)
    # ERRORS M539: the store's pool is closed after each test; left to the garbage collector, idle connections piled up
    # (68 idle after 116 tests, a peak of 98 of 100) until a later test failed 'too many clients already'
    try:
        yield s
    finally:
        s.close()

# Phase 4 (the advisor's check of 2026-11-22): every test runs as the superuser, so a grant the runtime role lacks never
# shows here and becomes a 500 deployed. EDGE_TEST_APP_ROLE=edge_bff_runtime runs every store connection (the app's and
# the helpers') as that role; tests/test_runtime_role.py runs the admin and support flows that way on every run.
APP_ROLE = os.environ.get('EDGE_TEST_APP_ROLE', '')


class RoleStore(Store):
    """A store whose every connection acts as `role` (SET LOCAL ROLE, so the pool's connection is the superuser again
    after the transaction)."""
    def __init__(self, database, role):
        super().__init__(database)
        self.role = role

    def connect(self):
        return self._as_role(super().connect())

    def _as_role(self, cm):
        import contextlib

        @contextlib.contextmanager
        def wrapped():
            with cm as c:
                c.execute(f'SET LOCAL ROLE {self.role}')
                yield c
        return wrapped()

@pytest.fixture
def settings(database):
    return Settings(database_url=database,orc_url='http://orc.invalid',orc_key='local-test-key',owner='local-test-owner',login='owner',password_verifier=password_verifier('local-test-password'),session_secret='local-test-secret-'*3,origin='http://testserver',environment='local',secure_cookie=False,worker_enabled=False,poll_seconds=0.005,admin_owners=('local-test-owner',))

class FakeOrc:
    # EXEC-MU-ACCOUNTS fix round (re-check R1-21): owner-aware as Orc is. A run, its conversation and a branch belong to
    # the owner that made them; another owner's read answers as Orc does (not found: None, or NOT_RUNNING for a stop),
    # so a route that relies on Orc alone for isolation is tested by edge-bff's suite too. A row a test puts into
    # `saved` itself, without an owner, stays readable by every owner (the single-owner tests).
    def __init__(self,status='COMPLETED'):self.status=status;self.saved={};self.calls=[];self.conversation_owner={}
    def mine(self,t,owner):return t.get('owner') in (None,owner)
    def conv_mine(self,conv,owner):return self.conversation_owner.get(conv) in (None,owner)
    def run(self,owner,id,payload):
        self.calls.append((owner,id,payload.copy()));conv=payload.get('conversation_id') or 'conv_'+uuid.uuid4().hex
        result={'request_id':id,'status':self.status,'response':{'response_type':'ANSWER','answer':'Saved answer <script>window.pwned=true</script>','assumptions':[],'limitations':[],'clarification_question':None,'research_plan':None},'execution':{'model':payload.get('model') or 'fixture-model','cost':0.001,'total_tokens':42,**({'reasoning_level':payload['reasoning_level']} if payload.get('reasoning_level') else {}),**({'lane':payload['lane']} if payload.get('lane') else {})},'conversation':{'conversation_id':conv,'persistence':'SAVED'},'options':[{'label':'Quick summary','route':'QUICK_SUMMARY'}]}
        if not self.conv_mine(conv,owner):
            from app.client import OrcError
            raise OrcError('CONVERSATION_NOT_FOUND',404)
        self.conversation_owner.setdefault(conv,owner)
        self.saved[id]={'request_id':id,'conversation_id':conv,'turn_status':'COMPLETED','run_status':self.status,'response':result,'user_message':payload['message'],'owner':owner};return result
    def stop(self,owner,id):
        if id in self.saved and not self.mine(self.saved[id],owner):return 'NOT_RUNNING'
        self.stopped=getattr(self,'stopped',[])+[id];return 'NOT_RUNNING' if id in self.saved else 'STOPPING'
    def request(self,owner,id):
        t=self.saved.get(id)
        if t is None or not self.mine(t,owner):return None
        same=[k for k,v in self.saved.items() if v['conversation_id']==t['conversation_id']]
        return dict(t,turn_index=same.index(id))
    # EXEC-ASK-BRANCH: Orc's branch (a new conversation continuing conv up to through_turn) and its lineage
    lineages={}
    def branch(self,owner,conv,through_turn):
        if not self.conv_mine(conv,owner):
            from app.client import OrcError
            raise OrcError('CONVERSATION_NOT_FOUND',404)
        new='conv_'+uuid.uuid4().hex;self.lineages=dict(self.lineages);self.conversation_owner[new]=owner
        self.lineages[new]=[*self.lineages.get(conv,[]),{'conversation_id':conv,'through_turn':through_turn}]
        self.branched=getattr(self,'branched',[])+[(conv,through_turn)]
        return {'conversation_id':new,'lineage':self.lineages[new]}
    def execution_ready(self,owner):return True
    def messages(self,owner,conv,after=-1,limit=20,through=None):
        if not self.conv_mine(conv,owner):return None
        turns=[dict(t,turn_index=i,status=t['turn_status'],created_at='2026-10-08T00:00:00+00:00',completed_at='2026-10-08T00:00:01+00:00') for i,t in enumerate(t for t in self.saved.values() if t['conversation_id']==conv)];turns=[t for t in turns if t['turn_index']>after and (through is None or t['turn_index']<=through)]
        if not turns and conv not in self.lineages and not any(t['conversation_id']==conv for t in self.saved.values()):return None
        return {'conversation_id':conv,'messages':turns[:limit],'has_more':len(turns)>limit,'next_after':turns[limit-1]['turn_index'] if len(turns)>limit else None,'research_plan':None,'lineage':self.lineages.get(conv,[])}
    # EXEC-MODELS: Orc's GET /v1/models (prices per one million tokens; Orc strips nothing, the BFF drops 'reasoning')
    MODELS={'models':[{'model':'deepseek/deepseek-v4.1-flash','label':'DeepSeek V4.1 Flash','reasoning_levels':['low','high','max'],'input_per_million':0.0441,'output_per_million':0.63,'cache_read_per_million':0.0054},
                      {'model':'z-ai/glm-5.3-flash','label':'GLM 5.3 Flash','reasoning_levels':['low','high','max'],'input_per_million':0.0261,'output_per_million':0.9,'cache_read_per_million':0.0108},
                      {'model':'xiaomi/mimo-v2.6-flash','label':'MiMo V2.6 Flash','reasoning_levels':['off','on'],'input_per_million':0.14,'output_per_million':0.28,'cache_read_per_million':0.0028},
                      {'model':'qwen/qwen3.8-flash','label':'Qwen3.8 Flash','reasoning_levels':['off','on'],'input_per_million':0.15,'output_per_million':0.47,'cache_read_per_million':0.016}],
            'prices_fetched_at':'2026-10-13T10:25:31+00:00','edge_default':{'model':'deepseek/deepseek-v4.1-flash','reasoning_level':'high'},
            'server_default':{'model':'deepseek/deepseek-v4.1-flash'}}
    def models(self,owner):self.model_reads=getattr(self,'model_reads',0)+1;return self.MODELS
    def progress(self,owner,id):return getattr(self,"PROGRESS",{}).get(id)
    def close(self):pass


# ERRORS M546 (the Phase 4 checker's page-tests-records-2, its test-out wf_c72ae04c-a73): app/main.py serves each page's
# frame from static/<page>-app, which only the image fills (Dockerfile COPY --from=... /build/<page>/dist ./static/...);
# a local run or CI builds into <page>/dist, so a browser test whose shell opens a tab without pointing that folder at
# the build got 404 for the frame (/backtest-app/, /admin-app/), caught by its Watch whenever the frame loaded before the
# check: a failure in about half the runs, passed in CI only through EDGE_TEST_BROWSER_RERUNS. Every test that opens a
# browser now gets every sub-app the image would hold: the mapping is read from the Dockerfile's COPY lines, so a new
# page is covered when its COPY line is added. A folder the test points elsewhere itself (a stand-in, 'not-built')
# keeps the test's own value (its setattr comes after this fixture); a folder already built in static/ is left as it is.
# A lab build (main.py's *_LAB_APP, the admin's build of a page that has one) is left as it is on disk: it would replace
# a stand-in the test points the public folder at for the admin (test_backtest_tab_in_the_browser), and a test that
# needs the lab build points its folder there itself (test_3f_lab_pages).
DOCKERFILE = Path(__file__).resolve().parents[1] / 'Dockerfile'
COPIED_BUILD = re.compile(r'^COPY --from=\S+ /build/(\S+) \./static/(\S+)\s*$', re.M)


def offer_beta_pages(monkeypatch, *tabs):
    """A site that still offers pages the live site has not (principal.BETA_ONLY_PAGES; the current Screener and the Backtest since EXEC-LIVE-PARITY):
    what those pages do for a paying account is held for the day a site offers them. Before the app is made."""
    from app import main as edge_main, principal
    for module, name in ((principal, 'BETA_ONLY_PAGES'), (principal, 'BETA_ONLY_TABS'), (edge_main, 'BETA_ONLY_TABS')):
        monkeypatch.setattr(module, name, getattr(module, name) - set(tabs or ('screener', 'backtest')))


def image_builds():
    """{static folder name: the page build the image copies there}, from the Dockerfile."""
    root = DOCKERFILE.parent
    return {folder: root / source for source, folder in COPIED_BUILD.findall(DOCKERFILE.read_text())}


@pytest.fixture(autouse=True)
def pages_without_engines(request, monkeypatch):
    """A test's site has no engine of its own (no address of a backtest-worker or screener-worker), and a page without one is not
    offered (principal.engineless_pages, UD974). What those pages do is still held here: they are offered as if their engines
    had an address; a test of the rule itself is marked `engine_rule`."""
    if not request.node.get_closest_marker('engine_rule'):
        from app import principal
        monkeypatch.setattr(principal, 'engineless_pages', lambda settings: frozenset())


@pytest.fixture(autouse=True)
def no_page_warm_up(request, monkeypatch):
    """The page files' warm-up (app/main.py, WARM_DELAY_S after the start) asks terminal-api by itself: on a slow machine its
    calls fell among those a test counts, and two access tests failed (ERRORS M1415, A4-F8). It never starts in a test;
    a test about it sets the wait itself."""
    from app import pages
    monkeypatch.setattr(pages, 'WARM_DELAY_S', 1e9)


@pytest.fixture(autouse=True)
def built_pages(request, monkeypatch):
    if not opens_browser(request.node):
        return
    from app import main
    builds = image_builds()
    for name, value in list(vars(main).items()):
        if name.endswith('_APP') and not name.endswith('_LAB_APP') and isinstance(value, Path) and value.parent == main.STATIC:
            build = builds.get(value.name)
            if build and not (value / 'index.html').is_file() and (build / 'index.html').is_file():
                monkeypatch.setattr(main, name, build)


# EXEC-SYNC-15DES step 3: migrations that take a right away from a seed plan. The tests of the mechanics (a paid account
# runs a backtest, a plan change reaches a queued job) keep the seed plans, so these are not applied to the shared test
# database; a test of such a migration, and the plan snapshot of ACCESS_MATRIX.md, apply them with `rights_changed` in a
# transaction that is rolled back.
RIGHTS_CHANGES = ('20261215_052_edge_bff_backtest_admin_only.sql', '20261215_053_edge_bff_default_plan_intraday.sql')
# A rights change that waits for a go of its own (the Terminal's next stage, the user 2026-12-15: "Sampai saya kasih go
# nanti"): not in the shared test database and not in the plan snapshot of ACCESS_MATRIX.md until it is applied.
HELD_CHANGES = ('20261215_054_edge_bff_terminal_next_stage_broker.sql',)
# 20261216_050 (the hourly candle for visitors and Free, SY1b, SY13 B) left this list with the release of live_hourly
# (SY18, the user 2026-12-17: "Akan dijalankan nanti bersamaan perbaikan tsb."): applied like every other migration


class rights_changed:
    """`with rights_changed(connection):` every RIGHTS_CHANGES migration applied on the connection, undone on leaving."""

    def __init__(self, connection, names=RIGHTS_CHANGES):
        self.c, self.names = connection, names

    def __enter__(self):
        folder = Path(__file__).resolve().parents[3] / 'database/migrations'
        self.c.execute('BEGIN')
        for name in self.names:
            body = '\n'.join(line for line in (folder / name).read_text().splitlines() if line.strip() not in ('BEGIN;', 'COMMIT;'))
            self.c.execute(body)
        return self.c

    def __exit__(self, *exc):
        self.c.execute('ROLLBACK')
        return False
