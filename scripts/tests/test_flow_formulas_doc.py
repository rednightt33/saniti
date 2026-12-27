"""ERRORS M1419 (A3-F6): verification/terminal_api/flow_indicators/FORMULAS.md is written by hand; the registry says what it must
hold. Every Flow indicator of flowRegistry.json has its row under its current name, the document names no other, and the
count of indicators with a Reference line is the registry's. (A formula itself is read by a person: the parity tests hold
the code to it.)"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DOC = (ROOT / 'verification/terminal_api/flow_indicators/FORMULAS.md').read_text()
REG = json.loads((ROOT / 'apps/edge-bff/terminal/src/data/flowRegistry.json').read_text())['indicators']


def test_every_indicator_has_one_row_under_its_name():
    rows = re.findall(r'^\| (FL\d+) \| ([^|]+?) \|', DOC, flags=re.M)
    assert sorted(rows) == sorted((r['id'], r['name']) for r in REG)


def test_every_output_a_row_can_name_is_named():
    named = dict(re.findall(r'^\| (FL\d+) \| [^|]+? \| ([^|]+?) \|', DOC, flags=re.M))
    for r in REG:
        if r['id'] >= 'FL53':                                    # the older rows word their outputs
            assert [x for x in r['outputs'] if not re.search(rf'\b{x}\b', named[r['id']])] == [], r['id']


def test_the_title_and_the_reference_line_count():
    ids = [r['id'] for r in REG]
    assert DOC.startswith(f'# Flow indicators {ids[0]}-{ids[-1]}:')
    (n,) = re.findall(r'`ref_params`, (\d+) today', DOC)
    assert int(n) == sum(any(q['key'] == 'ref' for q in r['params']) for r in REG)
