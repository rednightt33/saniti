"""EXEC-TERMINAL-REFINE R2 (the user 2026-12-15: "Dokumen ini harus selalu di update to avoid that same slop happens ...
Agents MD harus mention dokumen ini dan MEWAJIBKAN untuk dibaca ... dan WAJIB agar dokumen ini diupdate terus ketika ada
slop2 baru"; defaults UD284 with "Go gelombang 1"): the guard of docs/known-slop/.

- Every ERRORS_AND_SOLUTIONS.md entry found or confirmed by a checker has its row, with its classes, in the index of
  docs/known-slop/KNOWN_SLOP.md. Found or confirmed by a checker: a row of verification/records/recheck_ledger.json with a
  run (a checker's) names the entry, or the entry's heading names a check round, a re-check, a checker, an auditor, a
  test-out or a checker's run id. Read from the records every time, not from a list: no cut-off date, every entry since the
  first checker round (M289, M408) is covered, and a new one fails here until it is catalogued.
- Every checker's ledger row that names no ERRORS entry is cited by its key under its class.
- The index names only entries, ledger keys and classes that exist; every class has its four parts and its checklist line.
- Every picture KNOWN_SLOP.md links exists, is a PNG of at most 80 KB, and every picture in screenshots/ is linked.
- A self-test plants an uncited checker entry and an uncited checker row and expects both to be caught, and leaves an
  entry found by the user alone.
Read-only; run by .github/workflows/records-status.yml."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FOLDER = ROOT / 'docs' / 'known-slop'
CATALOGUE = FOLDER / 'KNOWN_SLOP.md'
CHECKLIST = FOLDER / 'CHECKLIST.md'
PICTURES = FOLDER / 'screenshots'
ERRORS = ROOT / 'ERRORS_AND_SOLUTIONS.md'
LEDGER = ROOT / 'verification' / 'records' / 'recheck_ledger.json'

# the words and run ids a heading uses for a finding of a checker (ERRORS headings since M408: "found <date> by check round
# <run>, <ids>", "re-check R1-..", "findings of the independent checkers", "the ultracode checker", "five auditors", a
# test-out, and the run ids agents_YYYYMMDD-<area>, wf_xxxxxxxx-xxx, CHK1210, SECTOR-QA-20261214, C1207, ca-check1)
CHECKER = re.compile(r'check round|re-check|checkers?\b|auditors?\b|test-out|agents_\d{8}|wf_[0-9a-f]{8}-|CHK\d{4}|'
                     r'SECTOR-QA-\d{8}|C1207|ca-check', re.I)
HEADING = re.compile(r'(?m)^### (M\d+)\b(.*)$')
INDEX_ROW = re.compile(r'(?m)^\| (M\d+) \| .* \| (KS-\d{2}(?:, KS-\d{2})*) \|$')
CLASS_HEAD = re.compile(r'(?m)^### (KS-\d{2}) \S')
LEDGER_LINE = re.compile(r'(?m)^- \*\*(KS-\d{2})\*\*: (.+)$')
PARTS = ('**Looks like.**', '**Why.**', '**Detect', '**Examples.**')
MAX_PICTURE = 80_000


def checker_found(errors_text, rows):
    """{ERRORS id: why it counts as found or confirmed by a checker}"""
    found = {}
    for m in HEADING.finditer(errors_text):
        if CHECKER.search(m.group(2)):
            found.setdefault(m.group(1), 'its heading names a checker')
    for r in rows:
        if r['run'].strip():
            for e in r['errors']:
                found.setdefault(e, f'ledger row {r["key"]}')
    return found


def checker_rows_without_entry(rows):
    return {r['key'] for r in rows if r['run'].strip() and not r['errors']}


def catalogue(text):
    classes = set(CLASS_HEAD.findall(text))
    index = {}
    for m in INDEX_ROW.finditer(text):
        index.setdefault(m.group(1), []).append(m.group(2).split(', '))
    keys = {}
    for m in LEDGER_LINE.finditer(text):
        for k in re.findall(r'`([^`]+)`', m.group(2)):
            keys.setdefault(k, []).append(m.group(1))
    return classes, index, keys


def uncited(errors_text, rows, text):
    _, index, keys = catalogue(text)
    out = [f'{i} ({why}): no row in the index of docs/known-slop/KNOWN_SLOP.md ("ERRORS entries"): add "| {i} | what | '
           f'KS-nn |" in id order with every class it shows (docs/known-slop/README.md, "Adding a slop")'
           for i, why in sorted(checker_found(errors_text, rows).items(), key=lambda x: int(x[0][1:])) if i not in index]
    out += [f'ledger row {k}: a checker\'s finding with no ERRORS entry, not cited in docs/known-slop/KNOWN_SLOP.md: add '
            f'`{k}` under its class in "Checker findings with no ERRORS entry"'
            for k in sorted(checker_rows_without_entry(rows) - set(keys))]
    return out


def load():
    return ERRORS.read_text(encoding='utf-8'), json.loads(LEDGER.read_text(encoding='utf-8'))['rows'], \
        CATALOGUE.read_text(encoding='utf-8')


def test_every_checker_found_entry_and_finding_is_catalogued():
    errors_text, rows, text = load()
    missing = uncited(errors_text, rows, text)
    assert missing == [], '\n'.join(missing)


def test_the_index_names_only_what_exists():
    errors_text, rows, text = load()
    classes, index, keys = catalogue(text)
    entries = {m.group(1) for m in HEADING.finditer(errors_text)}
    problems = [f'{i}: no ### {i} entry in ERRORS_AND_SOLUTIONS.md' for i in index if i not in entries]
    problems += [f'{i}: {len(v)} rows in the index, one is kept' for i, v in index.items() if len(v) > 1]
    ids = [m.group(1) for m in INDEX_ROW.finditer(text)]
    if ids != sorted(ids, key=lambda x: int(x[1:])):
        problems.append('the index rows are not in id order')
    ledger_keys = {r['key'] for r in rows}
    problems += [f'ledger key {k}: not a row of recheck_ledger.json' for k in keys if k not in ledger_keys]
    problems += [f'ledger key {k}: cited under {v}' for k, v in keys.items() if len(v) > 1]
    named = {c for v in index.values() for cs in v for c in cs} | {c for v in keys.values() for c in v}
    problems += [f'class {c}: named in the index, no "### {c} <name>" section' for c in sorted(named - classes)]
    assert problems == [], '\n'.join(problems)


def test_every_class_has_its_parts_and_its_checklist_line():
    text = CATALOGUE.read_text(encoding='utf-8')
    checklist = CHECKLIST.read_text(encoding='utf-8')
    heads = list(CLASS_HEAD.finditer(text))
    assert len(heads) >= 30, 'the classes of KNOWN_SLOP.md were not found (### KS-nn <name>)'
    problems = []
    for n, m in enumerate(heads):
        end = heads[n + 1].start() if n + 1 < len(heads) else text.find('\n## ', m.end())
        body = text[m.start():end if end > 0 else len(text)]
        problems += [f'{m.group(1)}: no {p} part' for p in PARTS if p not in body]
        if f'[{m.group(1)}]' not in checklist:
            problems.append(f'{m.group(1)}: no line in CHECKLIST.md naming [{m.group(1)}]')
    numbers = [int(m.group(1)[3:]) for m in heads]
    if numbers != list(range(1, len(numbers) + 1)):
        problems.append(f'the classes are not numbered KS-01, KS-02, ... in order: {numbers}')
    assert problems == [], '\n'.join(problems)


def test_every_picture_is_linked_present_and_small():
    text = CATALOGUE.read_text(encoding='utf-8')
    linked = set(re.findall(r'\]\(screenshots/([^)\s]+)\)', text))
    present = {p.name for p in PICTURES.iterdir() if p.is_file()} if PICTURES.is_dir() else set()
    problems = [f'screenshots/{n}: linked, not in the folder' for n in sorted(linked - present)]
    problems += [f'screenshots/{n}: in the folder, not linked from KNOWN_SLOP.md' for n in sorted(present - linked)]
    for n in sorted(present & linked):
        data = (PICTURES / n).read_bytes()
        if not data.startswith(b'\x89PNG\r\n\x1a\n'):
            problems.append(f'screenshots/{n}: not a PNG')
        if len(data) > MAX_PICTURE:
            problems.append(f'screenshots/{n}: {len(data)} bytes, at most {MAX_PICTURE} (a crop of the defect only)')
    assert linked, 'KNOWN_SLOP.md links no picture'
    assert problems == [], '\n'.join(problems)


def test_the_guard_catches_a_planted_uncited_finding():
    errors_text, rows, text = load()
    planted_heading = ('\n### M99999 — planted: a label cut at 316 px (found 2026-12-15 by check round '
                       'agents_20261215-selftest, X-01; fixed in `0000000`)\n\n- **Symptom:** planted.\n')
    by_user = '\n### M99998 — planted: found by the user (2026-12-15; fixed)\n\n- **Symptom:** planted.\n'
    planted_row = dict(rows[0], key='agents_20261215-selftest/X-02', run='agents_20261215-selftest', errors=[])
    planted_named = dict(rows[0], key='agents_20261215-selftest/X-03', run='agents_20261215-selftest', errors=['M99997'])
    found = uncited(errors_text + planted_heading + by_user, rows + [planted_row, planted_named], text)
    assert any(f.startswith('M99999 ') for f in found), 'a checker-found entry without its index row was not caught'
    assert any(f.startswith('M99997 ') for f in found), 'an entry a checker\'s ledger row names was not caught'
    assert any('agents_20261215-selftest/X-02' in f for f in found), 'a checker row without an entry was not caught'
    assert not any(f.startswith('M99998 ') for f in found), 'an entry found by the user was taken for a checker\'s'
    catalogued = text + ('\n| M99997 | planted | KS-01 |\n| M99999 | planted | KS-01 |\n'
                         '- **KS-01**: `agents_20261215-selftest/X-02`\n')
    assert uncited(errors_text + planted_heading + by_user, rows + [planted_row, planted_named], catalogued) == []
