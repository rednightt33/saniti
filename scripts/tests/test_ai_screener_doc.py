"""EXEC UD1035 (the user 2026-12-29: "konsep atau tata cara pembuatan AI screener ini mesti dituangkan dalam satu dokumen [...] yang harus mention di agents.md"): AI_SCREENER.md says what the code does. What it lists is read from the
code itself, never written here a second time: the kinds of answers, the limits, the models, the topics, the checks after the model has written, every file it names, and that each open item and each error it names is there."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'apps/screener-table/src'
DOC = ROOT / 'AI_SCREENER.md'


def section(text, n):
    """The text of section n, its heading left out."""
    part = re.split(rf'^## {n}\. [^\n]*\n', text, maxsplit=1, flags=re.M)
    assert len(part) == 2, f'AI_SCREENER.md has no section {n}'
    return re.split(r'^## \d', part[1], maxsplit=1, flags=re.M)[0]


def firsts(text, head):
    """The first cell of each row of the table under a head line, without its marks."""
    body = text[text.index(head):].split('\n')[2:]
    out = []
    for line in body:
        if not line.startswith('|'):
            break
        out.append(line.split('|')[1].strip().strip('`'))
    return out


def constant(text, name):
    """The whole number of `NAME = 1_000` in a list of constants or alone."""
    found = re.findall(rf'\b{name} = ([\d_]+)', text)
    assert len(found) == 1, f'{name}: {len(found)} times in its file'
    return int(found[0].replace('_', ''))


def test_the_kinds_of_answers():
    chat = (SRC / 'chat.ts').read_text()
    kinds = re.findall(r"'([a-z]+)'", re.search(r'export const SCHEMA = obj\(\{ answer: one\(([^)]*)\)', chat).group(1))
    assert len(kinds) >= 8
    assert sorted(firsts(section(DOC.read_text(), 3), '| `answer` | The question |')) == sorted(kinds), 'AI_SCREENER.md section 3 and chat.ts SCHEMA name other kinds of answers'


def test_the_checks_after_the_model():
    chat, rows = (SRC / 'chat.ts').read_text(), firsts(section(DOC.read_text(), 3), '| Check in `chat.ts` | Finds |')
    own = chat + (SRC / 'on-chart.ts').read_text() + (SRC / 'names.ts').read_text() + (SRC / 'no-figure.ts').read_text() + (SRC / 'taken-off.ts').read_text() + ''.join((SRC / f).read_text() for f in ('unheld.ts', 'free-said.ts', 'held-period.ts'))
    assert len(rows) >= 10
    for name in rows:
        assert re.search(rf'\bfunction {name}\(', own), f'{name} is no function of chat.ts any more'
    # those every list is held against, whichever way it is made
    chain = re.search(r'const checks = \(ask: Ask, mine: Ask, of\?: Said\): void => \{(.*?)\n    \}, ofPeriod', chat, re.S).group(1)
    named = {n for n in re.findall(r'([a-zA-Z]+)\(', chain) if re.search(rf'\bfunction {n}\(', own)}
    assert len(named) >= 10 and named <= set(rows), f'a check of chat.ts has no row in AI_SCREENER.md section 3: {named - set(rows)}'


def test_the_limits():
    rows = re.findall(r'^\| `(\w+)` \| `([^`]+)` \| (\d+) \|', section(DOC.read_text(), 4), re.M)
    assert len(rows) >= 15
    for name, file, value in rows:
        assert constant((ROOT / file).read_text(), name) == int(value), f'{name} of {file} is another number than AI_SCREENER.md says'


def test_the_models_and_the_topics():
    doc, models = DOC.read_text(), re.search(r'export const MODELS: Model\[\] = \[(.*)\];', (SRC / 'model.ts').read_text()).group(1)
    ids = re.findall(r"id: '([^']+)'", models)
    said = re.findall(r'`((?:deepseek|xiaomi)/[^`]+)`', section(doc, 4))
    assert said == ids, 'the models of AI_SCREENER.md section 4, in their order, are not those of model.ts'
    topics = [k for k in json.loads((ROOT / 'apps/screener-table/topics.json').read_text()) if k != 'note']
    line = section(doc, 3).split('**The topics**', 1)[1].split('The model names the topic', 1)[0]
    assert re.findall(r'`([a-z]+)`', line) == topics, 'the topics of AI_SCREENER.md section 3 are not those of topics.json'


def test_every_file_it_names_is_there():
    doc = DOC.read_text()
    whole = {x for x in re.findall(r'`([\w./-]+/[\w.-]+\.(?:ts|py|mjs|css|json|md|sh|yml))`', doc)}
    assert len(whole) >= 25
    roots = (ROOT, SRC.parent, ROOT / 'apps/edge-bff/ai_screener/src', ROOT / 'apps/edge-bff')
    assert [x for x in sorted(whole) if not any((r / x).is_file() for r in roots)] == []
    # a name alone is a file of the engine, the page, its backend, its checks or the root
    near = [SRC, SRC.parent, ROOT / 'apps/edge-bff/ai_screener/src', ROOT / 'apps/edge-bff/app', ROOT / 'verification/screener/new_screener', ROOT]
    alone = set(re.findall(r'`([\w-]+\.(?:ts|py|json|md))`', doc)) - {'asked.json'}
    assert [x for x in sorted(alone) if not any((r / x).is_file() for r in near)] == []


def test_every_error_and_open_item_it_names_is_recorded():
    doc, errors, plan = DOC.read_text(), (ROOT / 'ERRORS_AND_SOLUTIONS.md').read_text(), (ROOT / 'EXEC.md').read_text()
    assert [m for m in sorted(set(re.findall(r'\bM\d{4}\b', doc))) if f'\n### {m} ' not in errors] == []
    assert [u for u in sorted(set(re.findall(r'\bUD\d{3,4}\b', doc))) if not re.search(rf'^\s*\| {u} \|', plan, re.M)] == []


def test_agents_md_sends_the_reader_here():
    assert '`AI_SCREENER.md`' in (ROOT / 'AGENTS.md').read_text()


def test_the_readers_on_made_up_texts():
    text = '## 1. A\nx\n## 2. B\n| Name | Value |\n|---|---|\n| `a` | 1 |\n| `b` | 2 |\n\nend\n## 3. C\n'
    assert firsts(section(text, 2), '| Name | Value |') == ['a', 'b']
    assert constant('export const X = 1, WHOLE_MS = 60_000, Y = 2;', 'WHOLE_MS') == 60000
