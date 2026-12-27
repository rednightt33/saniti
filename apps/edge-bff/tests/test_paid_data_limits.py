"""ERRORS M1508, UD954, migration 20261227_090 (the user 2026-12-27: "Naikkan batas Paid"): a sold plan's limit of files, a unit the site chooses, never
binds before its limit of stocks, a unit a person knows."""
import psycopg
import pytest

from test_tab_states import MIGRATIONS

NAME = '20261227_090_edge_bff_paid_data_limits.sql'
# read in terminal.access_log on 2026-12-27 (verification/page_load/quota_use.py): one opening of a stock in the Terminal, and every page once with
# the Terminal's lists. A page or a file added raises them here, and the plan with them
FILES_A_STOCK, FILES_OF_THE_PAGES = 5, 65
SOLD = """SELECT p.plan_key, (SELECT value FROM edge_bff.plan_capabilities h WHERE h.plan_key = p.plan_key AND h.capability_key = 'terminal.files_per_hour')::int AS files,
    (SELECT value FROM edge_bff.plan_capabilities h WHERE h.plan_key = p.plan_key AND h.capability_key = 'terminal.tickers_per_hour')::int AS stocks,
    (SELECT value FROM edge_bff.plan_capabilities h WHERE h.plan_key = p.plan_key AND h.capability_key = 'terminal.megabytes_per_day')::int AS mb
    FROM edge_bff.plans p WHERE NOT p.for_guests AND NOT p.is_default
    AND NOT EXISTS (SELECT 1 FROM edge_bff.plan_capabilities h WHERE h.plan_key = p.plan_key AND h.capability_key = '*')"""


def test_an_hour_of_stocks_each_opened_twice_and_every_page_fits_a_sold_plans_files(database):
    with psycopg.connect(database) as c:
        plans = c.execute(SOLD).fetchall()
    assert plans
    for plan, files, stocks, mb in plans:
        assert files >= 2 * stocks * FILES_A_STOCK + FILES_OF_THE_PAGES, (plan, files, stocks)
        assert (files, stocks, mb) == (1500, 60, 2000), plan


def test_the_migration_changes_the_two_limits_of_the_sold_plans_alone_and_refuses_a_second_run(database):
    text = (MIGRATIONS / NAME).read_text()
    with psycopg.connect(database) as c, pytest.raises(psycopg.errors.RaiseException, match='ran already'):
        c.execute(text)
    lines = text.splitlines()
    tail = lines[max(i for i, line in enumerate(lines) if line.strip() == 'COMMIT;') + 1:]
    start, end = (next(i for i, line in enumerate(tail) if line.strip() == w) for w in ('-- BEGIN;', '-- COMMIT;'))
    rows = 'SELECT plan_key, capability_key, value::text, version FROM edge_bff.plan_capabilities ORDER BY 1, 2'
    with psycopg.connect(database) as c:                              # nothing of it stays: the transaction is given up
        now = c.execute(rows).fetchall()
        sold = {r[0] for r in c.execute(SOLD).fetchall()}
        c.execute('\n'.join(line[3:] for line in tail[start + 1:end]))
        before = c.execute(rows).fetchall()
        moved = {(p, k, v) for p, k, v, _ in now} - {(p, k, v) for p, k, v, _ in before}
        assert moved == {(p, k, v) for p in sold for k, v in (('terminal.files_per_hour', '1500'), ('terminal.megabytes_per_day', '2000'))}
        c.execute('\n'.join(x for x in lines if x.strip() not in ('BEGIN;', 'COMMIT;') and not x.startswith('--')))
        after = c.execute(rows).fetchall()
        assert [r[:3] for r in after] == [r[:3] for r in now]
        # a new version, so a page that is open reads the account's rights again
        versions = {(p, k): v for p, k, _, v in before}
        assert all(v == versions[p, k] + (1 if (p, k) in {m[:2] for m in moved} else 0) for p, k, _, v in after)
        c.rollback()
