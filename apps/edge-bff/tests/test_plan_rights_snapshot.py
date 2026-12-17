"""EXEC-SYNC-15DES step 6: verification/records/plan_rights.json, the source of ACCESS_MATRIX.md's generated section,
equals what the edge_bff migrations leave in a database (the plans, the capabilities and each plan's rights). A
migration that changes a plan or a capability fails this test until the snapshot is rewritten:

    ACCESS_MATRIX_DATABASE_URL=<a database with every edge_bff migration> python3 scripts/access_matrix_doc.py --snapshot

(this test's own database is one: run it with EDGE_WRITE_PLAN_RIGHTS=1 to rewrite the file from it), then
`python3 scripts/access_matrix_doc.py --write` and the hand-written rows of ACCESS_MATRIX.md the change touches."""
import os
import sys
from pathlib import Path

import psycopg

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / 'scripts'))
import access_matrix_doc as doc  # noqa: E402
from conftest import rights_changed  # noqa: E402


def test_the_snapshot_is_what_the_migrations_leave(database):
    # with the rights changes the shared test database leaves out (conftest.RIGHTS_CHANGES), undone afterwards
    with psycopg.connect(database, autocommit=True) as c, rights_changed(c):
        now = doc.snapshot_text(doc.snapshot(c))
    if os.environ.get('EDGE_WRITE_PLAN_RIGHTS') == '1':
        doc.SNAPSHOT.write_text(now)
    assert doc.SNAPSHOT.read_text() == now, (
        'verification/records/plan_rights.json differs from the migrated database: run this test with '
        'EDGE_WRITE_PLAN_RIGHTS=1 (or scripts/access_matrix_doc.py --snapshot), then scripts/access_matrix_doc.py '
        '--write, and update the hand-written rows of ACCESS_MATRIX.md the change touches')
