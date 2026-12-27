"""STRATEGY_FORMULAS.md describes the strategy engine (EXEC-STRATEGY-ENGINE): its generated section equals the setups, the condition kinds and
the paper rules of the repository (scripts/strategy_formulas_doc.py --repo), and its explanation was written for them."""
import subprocess
import sys
from pathlib import Path

import pytest

pytestmark = pytest.mark.generated_file

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts'))
import strategy_formulas_doc as doc  # noqa: E402


def test_the_document_is_current():
    run = subprocess.run([sys.executable, str(ROOT / 'scripts/strategy_formulas_doc.py'), '--repo'], capture_output=True, text=True)
    assert run.returncode == 0, run.stdout + run.stderr


def test_every_kind_and_setup_is_in_it():
    text, found = doc.DOC.read_text(), [k for _, k in doc.kinds()]
    assert len(found) >= 7 and all(f'| `{k}` |' in text for k in found), found
    assert all(f'| {n} |' in text for n in ('Merah A', 'Merah C', 'Merah D', 'Merah E'))


def test_a_changed_engine_is_reported_with_the_way_out(monkeypatch):
    text = doc.DOC.read_text()
    assert doc.problems(text) == []
    moved = dict(doc.fingerprints(), **{'setups.json': 'b' * 32})
    monkeypatch.setattr(doc, 'fingerprints', lambda: moved)
    found = doc.problems(text)
    assert any('--write' in p for p in found) and any('another version of setups.json' in p for p in found)
