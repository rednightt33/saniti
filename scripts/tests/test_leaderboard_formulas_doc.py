"""LEADERBOARD_FORMULAS.md describes the Leaderboard code (EXEC-LEADERBOARD): its generated section equals the constants,
columns and fingerprints of apps/terminal-publisher/leaderboard.py, apps/broker-pnl-worker/src/leaderboard.ts and the
page's files that compute figures (apps/edge-bff/leaderboard/src) (scripts/leaderboard_formulas_doc.py --check), the
explanation was written for those fingerprints, and the three places apply one z-score, percentile and top-3 rule
(decision 8: the spec's rule on every panel)."""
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


def test_the_pages_window_percentile_is_the_z_score_rule(monkeypatch):
    text = doc.DOC.read_text()
    page = dict(doc.page_constants(), PCTL_MIN='59')
    monkeypatch.setattr(doc, 'page_constants', lambda: page)
    assert any("page's window percentile and the z-score apply different rules (PCTL_MIN 59 against Z_MIN 60" in p
               for p in doc.problems(text))


def test_every_page_file_that_computes_a_figure_is_fingerprinted_and_its_constants_shown():
    text = doc.DOC.read_text()
    for f in doc.PAGE_FILES:
        assert f'page/{f}=' in text and (doc.PAGE / f).exists(), f
    for name, *_ in doc.PAGE_CONSTANTS:
        assert f'| `{name}` |' in text, name


def test_a_changed_module_is_reported_with_the_way_out(monkeypatch):
    text = doc.DOC.read_text()
    now = doc.fingerprints()
    for key in ('src/leaderboard.ts', 'page/panels.ts'):        # a worker or a page change without the document fails
        moved = dict(now, **{key: 'b' * 32})
        monkeypatch.setattr(doc, 'fingerprints', lambda moved=moved: moved)
        assert any(f'explanation was written for another version of {key}:' in p for p in doc.problems(text))
    monkeypatch.undo()
    stale = text.replace('| `Z_MIN` | 60 | pembanding minimal; kurang', '| `Z_MIN` | 61 | pembanding minimal; kurang')
    assert any('--write' in p for p in doc.problems(stale))
