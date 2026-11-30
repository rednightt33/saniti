"""CORP_ACTION_FORMULAS.md describes the Corporate Actions code (EXEC-CORP-ACTION; AGENTS.md "Mandatory workflow", the
Overview's rule applied to the Corporate Actions page). Without a database: the constants and fingerprints written in the
document equal those of corp_actions.py and of the newest migration defining the three payout functions
(scripts/corp_action_formulas_doc.py --repo), and the explanation was written for those fingerprints. The functions as dev
holds them are compared by --check in .github/workflows/database-schema-docs.yml."""
import hashlib
import subprocess
import sys
from pathlib import Path

import pytest

pytestmark = pytest.mark.generated_file

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts'))
import corp_action_formulas_doc as doc  # noqa: E402


def test_the_document_names_the_corporate_actions_code():
    run = subprocess.run([sys.executable, str(ROOT / 'scripts/corp_action_formulas_doc.py'), '--repo'], capture_output=True,
                         text=True)
    assert run.returncode == 0, run.stdout + run.stderr


def test_every_constant_and_the_three_functions_are_found():
    assert set(doc.publisher_constants()) == {n for n, _ in doc.CONSTANTS}
    assert doc.publisher_constants()['FILE'] == 'corp_actions-events'
    fns = doc.migration_functions()
    assert set(fns) == set(doc.FUNCTIONS) and all(len(fp) == 32 for _, fp in fns.values())
    assert doc.fingerprints()['corp_actions.py'] == hashlib.md5(doc.PUBLISHER.read_bytes()).hexdigest()


def test_a_changed_formula_is_reported_with_the_way_out(monkeypatch):
    text = doc.DOC.read_text()
    assert doc.problems(text) == []
    moved = dict(doc.fingerprints(), **{'corporate_action_payout': 'b' * 32})
    monkeypatch.setattr(doc, 'fingerprints', lambda: moved)
    out = doc.problems(text)
    assert any('explanation was written for another version of corporate_action_payout' in p for p in out)
    stale = text.replace('| `SCHEMA` | 1 |', '| `SCHEMA` | 2 |')
    monkeypatch.undo()
    assert any('--write' in p for p in doc.problems(stale))
