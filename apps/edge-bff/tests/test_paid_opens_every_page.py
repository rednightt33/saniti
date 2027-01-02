"""EXEC-LIVE-PARITY stage 3, migration 20261227_070 (the user 2026-12-27: "tidak ada yang disembunyikan semuanya 1:1"; Paid "B. Buka semua"): what each
plan sees of each page of the live site. The pages are read from the release file and the plans from the database, so a page released later without
a decision for the paid plan, the visitors and the Free accounts fails here."""
import psycopg
import pytest
from fastapi.testclient import TestClient

from app import releases
from app.main import create_app
from app.principal import ABSENT, BETA_ONLY_PAGES, EXAMPLE, LOCKED, OPEN
from conftest import FakeOrc
from test_tab_states import MIGRATIONS, live, principals, state_of

NAME = '20261227_070_edge_bff_paid_opens_every_page.sql'
# the pages a visitor and a Free account see with their names closed or as an example, every page since EXEC-VISITOR-LIVE (20270103_010, the user 2027-01-02: "Semua sekaligus"); the Terminal opens; any other one would be a locked card
EXAMPLES = {'overview', 'sector', 'watchlist', 'radar', 'screener2', 'alerts', 'broker_pnl', 'corp_actions', 'leaderboard', 'pattern_scan'}


def pages():
    """The live site's pages: every released tab but the beta's, support, a dialog of the rail, and plans, where a Free account chooses one."""
    return sorted(t for t, stage in releases.CURRENT.tabs().items() if stage == releases.RELEASED and t not in BETA_ONLY_PAGES and t not in ('support', 'plans'))


def test_paid_opens_every_page_of_the_live_site_and_the_others_see_an_example_or_a_card(settings, store):
    app = create_app(live(settings), store, FakeOrc())
    with TestClient(app) as c:
        found = principals(app, store, c)
        assert {'terminal', 'leaderboard', 'broker_pnl', 'pattern_scan', 'alerts', 'corp_actions', 'screener2'} <= set(pages())
        for plan, (row, p) in found.items():
            for tab in pages():
                want = OPEN if tab == 'terminal' or not (row['for_guests'] or row['is_default']) else EXAMPLE if tab in EXAMPLES else LOCKED
                assert state_of(p, tab) == want, (plan, tab, state_of(p, tab), want)
            for tab in sorted(BETA_ONLY_PAGES) + sorted(releases.lab_tabs()):
                assert state_of(p, tab) == ABSENT, (plan, tab)
            # the main page's Custom periods stay the beta's (UD126), whoever asks
            assert isinstance(p, set) or not p.can('broker_pnl_lab.custom')


def test_the_migration_refuses_a_second_run_and_carries_its_way_back(database):
    text = (MIGRATIONS / NAME).read_text()
    with psycopg.connect(database) as c, pytest.raises(psycopg.errors.RaiseException, match='ran already'):
        c.execute(text)
    lines = text.splitlines()
    tail = lines[max(i for i, line in enumerate(lines) if line.strip() == 'COMMIT;') + 1:]
    start, end = (next(i for i, line in enumerate(tail) if line.strip() == w) for w in ('-- BEGIN;', '-- COMMIT;'))
    back = '\n'.join(line[3:] for line in tail[start + 1:end])
    rows = 'SELECT plan_key, capability_key, value::text FROM edge_bff.plan_capabilities ORDER BY 1, 2'
    with psycopg.connect(database) as c:                              # nothing of it stays: the transaction is given up
        now = c.execute(rows).fetchall()
        c.execute(back)
        gone = set(now) - set(c.execute(rows).fetchall())
        assert {k for _, k, _ in gone} == {'leaderboard.view', 'broker_pnl.view', 'broker_pnl.criterion', 'pattern_scan.view', 'pattern_scan.teaser'}
        c.execute('\n'.join(x for x in lines if x.strip() not in ('BEGIN;', 'COMMIT;') and not x.startswith('--')))
        assert c.execute(rows).fetchall() == now
        c.rollback()
