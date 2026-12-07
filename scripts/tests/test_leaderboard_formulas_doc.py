"""LEADERBOARD_FORMULAS.md describes the Leaderboard code (EXEC-LEADERBOARD): its generated section equals the constants,
columns and fingerprints of apps/terminal-publisher/leaderboard.py and apps/broker-pnl-worker/src/leaderboard.ts
(scripts/leaderboard_formulas_doc.py --check), the explanation was written for those fingerprints, and the two modules
apply one z-score and top-3 rule (decision 8: the spec's rule on every panel)."""
import subprocess
import sys
from pathlib import Path

import pytest

pytestmark = pytest.mark.generated_file

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts'))
import leaderboard_formulas_doc as doc  # noqa: E402


def test_the_document_names_the_leaderboard_code():
    run = subprocess.run([sys.executable, str(ROOT / 'scripts/leaderboard_formulas_doc.py'), '--check'], capture_output=True, text=True)
    assert run.returncode == 0, run.stdout + run.stderr


def test_every_column_of_the_files_is_in_the_document():
    text = doc.DOC.read_text()
    for name in (*doc.constants()['DAY_COLUMNS'], *doc.constants()['NONREG_COLUMNS'], *doc.worker_constants()['CUSTOM_COLUMNS']):
        assert f'`{name}`' in text, name


def test_the_publisher_and_the_worker_share_the_z_score_and_top3_rule(monkeypatch):
    text = doc.DOC.read_text()
    assert doc.problems(text) == []
    worker = dict(doc.worker_constants(), Z_MIN=30)
    monkeypatch.setattr(doc, 'worker_constants', lambda: worker)
    assert any('different rules (Z_MIN 60 against 30)' in p for p in doc.problems(text))


def test_a_changed_module_is_reported_with_the_way_out(monkeypatch):
    text = doc.DOC.read_text()
    moved = dict(doc.fingerprints(), **{'src/leaderboard.ts': 'b' * 32})
    monkeypatch.setattr(doc, 'fingerprints', lambda: moved)
    assert any('explanation was written for another version of src/leaderboard.ts' in p for p in doc.problems(text))
    monkeypatch.undo()
    stale = text.replace('| `Z_MIN` | 60 | pembanding minimal; kurang', '| `Z_MIN` | 61 | pembanding minimal; kurang')
    assert any('--write' in p for p in doc.problems(stale))
