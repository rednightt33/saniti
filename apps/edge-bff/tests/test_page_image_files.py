"""Every page of EDGE is built in the image from the files its stage of the Dockerfile copies, and on a developer's disk from the whole repository: a file of another page that is imported and not copied is found by the deploy alone (ERRORS M1691: the AI
Screener's page and the Screener's line.ts; its deploy of 2026-12-29 failed). Read from the Dockerfile, so a new page or a new import is covered without a line here."""
import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
STAGE = re.compile(r'^FROM \S+ AS (\w+)$', re.M)
IMPORT = re.compile(r"""(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.{1,2}/[^'"]+)['"]""")


def stages():
    """page -> the folders and files of the repository its stage has, those that are built by `npm run build` from a folder of the same name."""
    text = (ROOT / 'Dockerfile').read_text().replace('\\\n', ' ')
    marks, out = [*STAGE.finditer(text)], {}
    for m, after in zip(marks, [*marks[1:], None]):
        body = text[m.end():after.start() if after else len(text)]
        at = re.search(r'^WORKDIR /build/(\S+)$', body, re.M)
        if not at or 'npm run build' not in body or not (ROOT / at[1] / 'src').is_dir():
            continue
        have = {}
        for line in re.findall(r'^COPY (?!--from)(.+)$', body, re.M):
            *given, to = line.split()
            base = Path('/build', at[1], to)
            for g in given:
                src = ROOT / g.rstrip('/')
                have[src] = Path(re.sub(r'/\./?|/\.$', '/', str(base))) / (src.name if len(given) > 1 or to.endswith('/') and src.is_file() else '') if src.is_file() and (to.endswith('/') or len(given) > 1) else Path(str(base).replace('/./', '/'))
        out[at[1]] = have
    return out


STAGES = stages()


def placed(have, f):
    """Whether the image has the file where the repository has it, beside the page (/build/<page> stands for apps/edge-bff/<page>)."""
    want = Path('/build') / f.relative_to(ROOT)
    for src, to in have.items():
        if f == src and to == want or src.is_dir() and src in f.parents and to / f.relative_to(src) == want:
            return True
    return False


@pytest.mark.parametrize('page', sorted(STAGES))
def test_the_image_has_every_file_the_page_is_built_from(page):
    have, todo, seen, lost = STAGES[page], [], set(), []
    # the pages' own tests stay out of the image (.dockerignore)
    todo += [f for f in (ROOT / page / 'src').rglob('*') if f.suffix in ('.ts', '.tsx', '.mts') and 'node_modules' not in f.parts]
    todo += [f for f in (ROOT / page).glob('*.ts')]
    while todo:
        f = todo.pop()
        if f in seen:
            continue
        seen.add(f)
        for name in IMPORT.findall(re.sub(r'/\*.*?\*/', '', f.read_text(), flags=re.S)):
            to = (f.parent / name.split('?')[0]).resolve()
            to = next((x for x in (to, to.with_name(to.name + '.ts'), to / 'index.ts') if x.is_file()), None)
            if to is None or not to.is_relative_to(ROOT):
                continue
            if not placed(have, to):
                lost.append(f'{f.relative_to(ROOT)} -> {to.relative_to(ROOT)}')
            elif to.suffix in ('.ts', '.tsx'):
                todo.append(to)
    assert not lost, f'Dockerfile, stage {page}: COPY these too: {sorted(set(lost))}'


def test_every_page_is_looked_at():
    ignored = (ROOT / '.dockerignore').read_text().split()
    assert not [p for p in STAGES if f'{p}/tests' not in ignored], 'a page whose tests are in the image is built from them too: read them above'
    assert {'ai_screener', 'screener2', 'terminal', 'overview'} <= set(STAGES) and len(STAGES) >= 10
