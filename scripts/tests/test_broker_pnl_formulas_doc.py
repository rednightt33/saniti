"""BROKER_PNL_FORMULAS.md describes the Broker P&L code (EXEC-BROKER-PNL; AGENTS.md "Mandatory workflow", the Overview's
rule applied to the Broker P&L). Without a database: the constants and fingerprints written in the document equal those of
the publisher module, terminal-api's module and the newest migration defining each feature_09 function
(scripts/broker_pnl_formulas_doc.py --repo), and the explanation was written for those fingerprints. The functions as dev
holds them are compared by --check in the daily workflow."""
import hashlib
import subprocess
import sys
from pathlib import Path

import pytest

pytestmark = pytest.mark.generated_file

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts'))
import broker_pnl_formulas_doc as doc  # noqa: E402


def test_the_document_names_the_broker_pnl_code():
    run = subprocess.run([sys.executable, str(ROOT / 'scripts/broker_pnl_formulas_doc.py'), '--repo'], capture_output=True, text=True)
    assert run.returncode == 0, run.stdout + run.stderr


def test_every_constant_and_function_is_found():
    c = doc.constants()
    assert c[(doc.PUBLISHER, 'PERIODS')] == ('20D', '1M', '3M', '6M', 'YTD') and c[(doc.API, 'MAX_BROKERS')] == 240
    fns = doc.migration_functions()
    assert set(fns) == set(doc.FUNCTIONS) and all(len(fp) == 32 for _, fp in fns.values())
    assert doc.fingerprints()['broker_pnl.py'] == hashlib.md5(doc.PUBLISHER.read_bytes()).hexdigest()


def test_a_changed_formula_is_reported_with_the_way_out(monkeypatch):
    text = doc.DOC.read_text()
    assert doc.problems(text) == []
    moved = dict(doc.fingerprints(), **{'feature_09_walk_step': 'b' * 32})
    monkeypatch.setattr(doc, 'fingerprints', lambda: moved)
    out = doc.problems(text)
    assert any('explanation was written for another version of feature_09_walk_step' in p for p in out)
    stale = text.replace('| `terminal-api broker_pnl.py` `MAX_BROKERS` | 240 |', '| `terminal-api broker_pnl.py` `MAX_BROKERS` | 30 |')
    monkeypatch.undo()
    assert stale != text and any('--write' in p for p in doc.problems(stale))


def test_terminal_api_answers_in_the_files_columns_and_decimals():
    """CONTRACT 5.1: the aggregate answer has the stocks file's columns, the Custom answer the sides file's (plus
    daily_net_value); the same names in the same order and the same decimals in both modules, so the page reads one
    shape whichever route its numbers came from."""
    pub, api = doc.module_constants(doc.PUBLISHER), doc.module_constants(doc.API)
    import ast
    for name in ('STOCK_COLUMNS', 'SIDE_COLUMNS'):
        published = [(n, d) for n, _, d in ast.literal_eval(pub[name])]
        answered = list(ast.literal_eval(api[name]))
        assert published == answered, name


def test_the_worker_answers_in_the_same_columns_and_decimals():
    """EXEC-BROKER-PNL BP-SVC: the broker-pnl-worker answers in terminal-api's place, so its columns and decimals
    (apps/broker-pnl-worker/src/answers.ts) are the publisher's and terminal-api's; its bounds are listed in the document."""
    import ast
    import re
    text = (doc.WORKER / 'answers.ts').read_text()
    api = doc.module_constants(doc.API)
    for name in ('STOCK_COLUMNS', 'SIDE_COLUMNS'):
        m = re.search(rf'^export const {name} = (\[.*?\]) as const;', text, re.M | re.S)
        assert m, name
        worker = [tuple(x) for x in ast.literal_eval(m.group(1).replace('null', 'None'))]
        assert worker == list(ast.literal_eval(api[name])), name
    assert doc.worker_constants() == {'MAX_BROKERS': 240, 'MAX_CUSTOM_SESSIONS': 63, 'MAX_CUSTOM_BYTES': 120_000_000}
    assert ast.literal_eval(api['MAX_CUSTOM_SESSIONS']) == doc.worker_constants()['MAX_CUSTOM_SESSIONS']
