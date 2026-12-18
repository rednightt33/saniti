"""EXEC-CHART-PATTERNS PS-D1 (the user 2026-12-18: "how the machine works, harus well documented ... kalau kita menambahkan
pattern baru, workflow dan lain-lain untuk build that new pattern harus bisa dilakukan dengan cara yang sama"):
CHART_PATTERNS.md section 4 has one row per type of the engine, and no row for a type the engine does not have. The types
are read from the engine itself (apps/edge-bff/chartpatterns/src/types.ts PATTERN_TYPES), never listed here, so a new
type fails this test until its row is written."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TYPES = ROOT / 'apps/edge-bff/chartpatterns/src/types.ts'
DOC = ROOT / 'CHART_PATTERNS.md'


def engine_types(text):
    """The names in `export const PATTERN_TYPES = [ ... ] as const;` (comments inside the list left out)."""
    m = re.search(r'export const PATTERN_TYPES\s*=\s*\[(.*?)\]\s*as const', text, re.S)
    assert m, f'{TYPES}: PATTERN_TYPES not found'
    body = re.sub(r'/\*.*?\*/', '', m.group(1), flags=re.S)
    return re.findall(r"'([a-z0-9_]+)'", body)


def documented_types(text):
    """The first cell of each row of section 4's table: `type`."""
    part = text.split('## 4. ', 1)
    assert len(part) == 2, f'{DOC}: section 4 (the pattern types) not found'
    section = part[1].split('\n## ', 1)[0]
    return re.findall(r'^\|\s*`([a-z0-9_]+)`\s*\|', section, re.M)


def test_every_engine_type_has_one_row_and_no_row_names_a_type_the_engine_lacks():
    types, rows = engine_types(TYPES.read_text(encoding='utf-8')), documented_types(DOC.read_text(encoding='utf-8'))
    assert len(types) >= 36 and len(types) == len(set(types)), types
    assert sorted(set(types) - set(rows)) == [], 'CHART_PATTERNS.md section 4 lacks a row for these engine types'
    assert sorted(set(rows) - set(types)) == [], 'CHART_PATTERNS.md section 4 names types the engine does not have'
    assert len(rows) == len(set(rows)), 'a type has two rows in CHART_PATTERNS.md section 4'


def test_the_check_sees_a_missing_and_an_unknown_row():
    """Self-test: the two readers on made-up texts."""
    src = "export const PATTERN_TYPES = ['a_up', 'a_down', /* comment 'x' */ 'b_up'] as const;"
    assert engine_types(src) == ['a_up', 'a_down', 'b_up']
    doc = '## 4. The pattern types\n\n| Type | x |\n|---|---|\n| `a_up` | 1 |\n| `c_up` | 2 |\n\n## 5. Next\n| `b_up` | 3 |\n'
    assert documented_types(doc) == ['a_up', 'c_up']
