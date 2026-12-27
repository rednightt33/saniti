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
    assert len(types) >= 30 and len(types) == len(set(types)), types
    assert sorted(set(types) - set(rows)) == [], 'CHART_PATTERNS.md section 4 lacks a row for these engine types'
    assert sorted(set(rows) - set(types)) == [], 'CHART_PATTERNS.md section 4 names types the engine does not have'
    assert len(rows) == len(set(rows)), 'a type has two rows in CHART_PATTERNS.md section 4'


def test_the_check_sees_a_missing_and_an_unknown_row():
    """Self-test: the two readers on made-up texts."""
    src = "export const PATTERN_TYPES = ['a_up', 'a_down', /* comment 'x' */ 'b_up'] as const;"
    assert engine_types(src) == ['a_up', 'a_down', 'b_up']
    doc = '## 4. The pattern types\n\n| Type | x |\n|---|---|\n| `a_up` | 1 |\n| `c_up` | 2 |\n\n## 5. Next\n| `b_up` | 3 |\n'
    assert documented_types(doc) == ['a_up', 'c_up']


CONFIG = ROOT / 'apps/edge-bff/chartpatterns/src/config.ts'
PAGE_MODEL = ROOT / 'apps/edge-bff/pattern_scan/src/model.ts'


def pole_factors(config_text):
    """Every `poleTargetK: <number>` the engine's profiles set (config.ts; the type's own line has no number)."""
    return [float(v) for v in re.findall(r'^\s*poleTargetK:\s*([0-9.]+)\s*,', config_text, re.M)]


def page_pole_factor(model_text):
    m = re.search(r'export const POLE_TARGET_FACTOR\s*=\s*([0-9.]+)\s*;', model_text)
    assert m, f'{PAGE_MODEL}: POLE_TARGET_FACTOR not found'
    return float(m.group(1))


def test_the_page_moves_a_pole_target_by_the_engines_own_factor():
    """CP69 B (the user 2026-12-18: "betul"): a pole's target is the breakout + poleTargetK x the pole, and the Pattern Scan
    page's own target (PS-R2, a pole start the person drags) moves by the same factor. The page cannot import the engine
    (its image build copies no chartpatterns/), so its constant is held to every profile's value here: a change of the
    engine's factor fails this test until the page's changes with it."""
    engine, page = pole_factors(CONFIG.read_text(encoding='utf-8')), page_pole_factor(PAGE_MODEL.read_text(encoding='utf-8'))
    assert engine, f'{CONFIG}: no profile sets poleTargetK'
    assert all(abs(k - page) < 1e-12 for k in engine), f'engine poleTargetK {engine} but the page moves targets by {page}'


def test_the_factor_readers_on_made_up_texts():
    assert pole_factors('  poleTargetK: number;\n  poleTargetK: 0.8,\n  x: 1,\n  poleTargetK: 0.75,\n') == [0.8, 0.75]
    assert page_pole_factor('export const POLE_TARGET_FACTOR = 0.8;') == 0.8


# ---- the sideways channel's limits by profile (check round 2026-12-26, E2-5 and E2-6: the text named one profile's value) ----

NOT_ASKED = {'maxStep': 1.0, 'maxFar': 1.0, 'minReal': 0, 'maxSecond': 1.0, 'minPrices': 0}


def limits_of(code, name):
    """{profile: {limit: value}} of a constant of calibration.ts."""
    body = code[code.index(f'export const {name} = '):]
    body = body[:body.index('} as const;')]
    return {profile: {k: float(v) for k, v in re.findall(r'(\w+): (-?[\d.]+)', re.search(rf'^  {profile}: \{{(.*?)\}}', body, re.M).group(1))}
            for profile in ('strict', 'loose')}


def table_of(doc):
    """{limit: (Strict, Loose, Lower TF)} of the document's table."""
    rows = re.findall(r'^  \| [^|]*\(`(\w+)`\) \| ([^|]+) \| ([^|]+) \| ([^|]+) \|$', doc, re.M)
    return {k: tuple(NOT_ASKED[k] if v.strip() == 'not asked' else float(v) for v in row) for k, *row in rows}


def test_the_sideways_limits_in_the_document_are_the_engines():
    code, table = (ROOT / 'apps/edge-bff/chartpatterns/src/calibration.ts').read_text(), table_of(DOC.read_text())
    main, low = limits_of(code, 'SIDEWAYS_LIMITS'), limits_of(code, 'SIDEWAYS_LOW_LIMITS')
    assert len(table) == 8
    for name, row in table.items():
        assert low['strict'][name] == low['loose'][name], f'{name}: the lower timeframe has one column, the profiles two values'
        assert row == (main['strict'][name], main['loose'][name], low['strict'][name]), name
