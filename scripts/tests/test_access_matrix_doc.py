"""ACCESS_MATRIX.md says what the plans grant now (EXEC-SYNC-15DES step 6): its generated section equals what
scripts/access_matrix_doc.py derives from verification/records/plan_rights.json, the release file's tabs and
principal.BETA_ONLY_PAGES; a tab, plan or right is never listed in the script."""
import json
import subprocess
import sys
from pathlib import Path

import pytest

pytestmark = pytest.mark.generated_file

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts'))
import access_matrix_doc as doc  # noqa: E402


def test_the_generated_section_is_current():
    run = subprocess.run([sys.executable, str(ROOT / 'scripts/access_matrix_doc.py'), '--check'], capture_output=True, text=True)
    assert run.returncode == 0, run.stdout + run.stderr


def test_every_tab_and_every_plan_is_in_the_document():
    data, tabs, beta_only = doc.sources()
    text = doc.written(doc.DOC.read_text())
    for tab in {t['id'] for t in tabs} | beta_only:
        assert f'(`{tab}`) |' in text, tab
    for plan in data['plans']:
        assert f"(paket `{plan['plan_key']}`)" in text, plan['plan_key']


def test_a_new_plan_a_new_tab_and_a_changed_right_appear_without_a_code_change(monkeypatch):
    """The generalization: a plan, a tab and a right the script has never seen."""
    data, tabs, beta_only = doc.sources()
    data = json.loads(json.dumps(data))
    data['plans'].append({'plan_key': 'pro', 'display_name': 'Pro', 'is_default': False, 'for_guests': False})
    data['capabilities']['macro.view'] = {'kind': 'flag', 'unit': None, 'display_name': 'Macro'}
    data['capabilities']['macro.example'] = {'kind': 'flag', 'unit': None, 'display_name': 'Macro example'}
    data['rights']['pro'] = {'macro.view': True}
    data['rights']['free']['macro.example'] = True
    data['capabilities']['macro.teaser'] = {'kind': 'flag', 'unit': None, 'display_name': 'Macro locked card'}
    data['rights']['paid']['macro.teaser'] = True
    tabs = tabs + [{'id': 'macro', 'stage': 'released'}, {'id': 'crypto', 'stage': 'lab'}]
    monkeypatch.setattr(doc, 'sources', lambda: (data, tabs, beta_only))
    text = doc.section()
    row = next(line for line in text.splitlines() if line.startswith('| Macro (`macro`)'))
    cells = [c.strip() for c in row.strip('|').split('|')]
    head = [c.strip() for c in next(line for line in text.splitlines() if line.startswith('| Modul')).strip('|').split('|')]
    got = dict(zip(head, cells))
    assert got['Tidak login (paket `guest`)'] == 'tidak ada'
    assert got['Login tanpa langganan (paket `free`)'] == 'contoh'
    assert got['Pro (paket `pro`)'] == 'penuh' and got['Paid (paket `paid`)'] == 'terkunci (kotak upgrade)'
    assert got['Admin (paket `admin`)'] == 'penuh'
    assert '| crypto (`crypto`) | tidak ada (tahap lab) |' in text
    assert doc.problems(doc.DOC.read_text()) and '--write' in doc.problems(doc.DOC.read_text())[0]


def test_a_page_only_the_beta_serves_is_opened_for_nobody_the_admin_included():
    data, tabs, beta_only = doc.sources()
    text = doc.written(doc.DOC.read_text())
    for tab in beta_only:
        row = next(line for line in text.splitlines() if f'(`{tab}`) |' in line)
        assert 'penuh' not in row and 'contoh' not in row and 'terbatas' not in row, row
