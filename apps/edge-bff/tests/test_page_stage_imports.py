"""ERRORS M919 (and M461, the same mechanism): every page build stage of apps/edge-bff/Dockerfile copies each file its
`npm run build` reads through an import. The Alerts page imported terminal/src/app/alertModel.ts, which its stage does not
copy: the beta's image build stopped (TS2307) while every local build and test, run in the whole repository, passed, and
the CI image build that catches it (edge-bff-image.yml) is read only at the end of the work. This runs in seconds without
Docker, in the targeted tests run before a deploy. The check (scripts/check_image_imports.mjs --stages) derives the stages,
their COPY lines, the .dockerignore and each page's tsconfig, so a new page, COPY line or import needs no change here."""
import os
import shutil
import subprocess
import textwrap
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[3]
SCRIPT = ROOT / 'scripts' / 'check_image_imports.mjs'
NODE = shutil.which('node')
needs_node = pytest.mark.skipif(NODE is None, reason='node is not installed')


def run(dockerfile):
    return subprocess.run([NODE, str(SCRIPT), '--stages', str(dockerfile)], cwd=ROOT, capture_output=True, text=True,
                          timeout=120)


@needs_node
def test_every_page_stage_copies_what_its_build_imports():
    r = run('apps/edge-bff/Dockerfile')
    assert r.returncode == 0, (
        'a page build stage of apps/edge-bff/Dockerfile lacks a file its build imports (the beta\'s image build fails '
        'with TS2307; ERRORS M919). Move what two apps share to shared/ (every page stage copies it) or add the COPY '
        f'line:\n{r.stdout}{r.stderr}')
    stages = [l for l in r.stdout.splitlines() if ' stage ' in l]
    assert len(stages) >= 13, f'the check read too few stages, so it would miss one:\n{r.stdout}'
    for page in ('terminal', 'backtest', 'screener', 'watchlist', 'alerts', 'admin'):
        assert any(f' stage {page}: ' in l for l in stages), f'stage {page} not walked:\n{r.stdout}'


@needs_node
def test_the_check_finds_an_import_the_stage_does_not_copy(tmp_path):
    """The check itself: a stage that copies its own folder and shared/ but imports a file of another app (a value import
    and a type-only one, which tsc --noEmit reads too) is refused, each import named; the same tree with the file moved
    to shared/ passes. A script the build does not read (scripts/) is no root."""
    ctx = tmp_path / 'ctx'
    files = {
        'Dockerfile': textwrap.dedent('''\
            FROM node:22-slim AS page
            WORKDIR /build/page
            COPY page/package.json ./
            COPY shared /build/shared
            COPY page/ ./
            RUN npm run build
        '''),
        '.dockerignore': 'page/tests\n',
        'page/package.json': '{}',
        'page/tsconfig.json': '{"include": ["src", "tests"]}',
        'page/src/main.ts': "import { A } from '../../other/src/words.ts';\nimport type { T } from '../../other/src/types';\nexport const x: T = A;\n",
        'page/scripts/tool.mjs': "import '../../other/src/unread.mjs';\n",
        'page/tests/a.test.ts': "import '../../other/src/test_only.ts';\n",
        'other/src/words.ts': "export const A = 1;\n",
        'other/src/types.ts': "export type T = number;\n",
        'other/src/unread.mjs': '',
        'other/src/test_only.ts': '',
        'shared/ok.ts': "export const B = 2;\n",
    }
    for name, text in files.items():
        p = ctx / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text)
    r = run(ctx / 'Dockerfile')
    assert r.returncode == 1, r.stdout + r.stderr
    missing = [l for l in r.stdout.splitlines() if l.startswith('MISSING')]
    assert any('other/src/words.ts' in l and 'page/src/main.ts' in l for l in missing), r.stdout
    assert any('other/src/types.ts' in l for l in missing), r.stdout
    assert not any('unread.mjs' in l or 'test_only' in l for l in missing), r.stdout

    (ctx / 'page/src/main.ts').write_text("import { B } from '../../shared/ok';\nexport const x = B;\n")
    r = run(ctx / 'Dockerfile')
    assert r.returncode == 0, r.stdout + r.stderr

    # ERRORS M1462: the page's config reading a file from the disk is no import; refused, and passes once it is one
    (ctx / 'page/vite.config.ts').write_text("import { readFileSync } from 'node:fs';\nexport default JSON.parse(readFileSync(new URL(`../other/src/${'a'}.json`, import.meta.url), 'utf8'));\n")
    r = run(ctx / 'Dockerfile')
    assert r.returncode == 1 and 'page/vite.config.ts' in r.stdout and 'import the file instead' in r.stdout, r.stdout + r.stderr
    (ctx / 'other/src/a.json').write_text('{}')
    (ctx / 'page/vite.config.ts').write_text("import a from '../other/src/a.json' with { type: 'json' };\nexport default a;\n")
    r = run(ctx / 'Dockerfile')
    assert r.returncode == 1 and 'other/src/a.json' in r.stdout, r.stdout + r.stderr
    (ctx / 'Dockerfile').write_text((ctx / 'Dockerfile').read_text().replace('COPY page/ ./', 'COPY other/src/a.json /build/other/src/a.json\nCOPY page/ ./'))
    r = run(ctx / 'Dockerfile')
    assert r.returncode == 0, r.stdout + r.stderr
