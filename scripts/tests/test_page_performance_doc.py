"""PAGE_PERFORMANCE.md section 7 (the user 2026-12-26: "MD ini harus bisa mendescribe secara penuh arsitektur atau gambaran bagaimana caranya sebuah aset itu di-load
jadi cepat ... harus diupdate terus"; "tidak perlu MD baru") is what another site will be built from, so what it says must be what the code does:

- every file it names exists, and every incident it cites is in ERRORS_AND_SOLUTIONS.md;
- every number of its table 7.10 is the one in the code;
- every function, log event and stored key its text leans on is still in the file it is said to be in;
- AGENTS.md sends an agent to it."""
import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
DOC = (ROOT / 'PAGE_PERFORMANCE.md').read_text()
ROAD = DOC[DOC.index('\n## 7. '):]
#: a short name in the text -> where it stands
SHORT = {'terminal/src/': 'apps/edge-bff/terminal/src/', 'shared/': 'apps/edge-bff/shared/'}
TOP = ('apps', 'database', 'docs', 'scripts', 'verification')


def part(number):
    return re.search(rf'^### {re.escape(number)} .*?(?=^### |\Z)', ROAD, re.S | re.M).group(0)


def test_every_file_it_names_exists():
    named = {n.rstrip('/') for n in re.findall(r'`([\w./-]+)`', ROAD) if re.search(r'\.(py|ts|mjs|md)$', n) or n.split('/')[0] == 'apps'}
    found = {}
    for n in named:
        full = next((v + n[len(k):] for k, v in SHORT.items() if n.startswith(k)), n)
        if '/' in n and full.split('/')[0] in TOP or n.endswith('.md'):
            found[n] = (ROOT / full).exists()
    assert len(found) >= 40, sorted(found)
    assert [n for n, there in sorted(found.items()) if not there] == []


def test_every_incident_it_cites_is_recorded():
    cited = set(re.findall(r'\bM(\d{3,4})\b', ROAD))
    recorded = set(re.findall(r'^### M(\d{3,4}) ', (ROOT / 'ERRORS_AND_SOLUTIONS.md').read_text(), re.M))
    assert len(cited) >= 18 and sorted(cited - recorded) == []


NUMBERS = re.findall(r'^\| `(\w+)` \| `([^`]+)` \| `([^`]+)` \|', part('7.10'), re.M)


def test_the_numbers_are_read():
    assert len(NUMBERS) == sum(line.startswith('| `') for line in part('7.10').splitlines()) >= 20


@pytest.mark.parametrize('name,value,path', NUMBERS, ids=[f'{Path(p).name}:{n}' for n, _, p in NUMBERS])
def test_a_number_is_the_one_in_the_code(name, value, path):
    text = (ROOT / path).read_text()
    assert re.search(rf'\b{name}(?:: int)? = {re.escape(value)}(?![\w.*])', text), \
        f'{path} no longer has {name} = {value}: write the new value, and why, in PAGE_PERFORMANCE.md section 7.10'


#: what the text explains a way of working with -> the file it stands in
LEANS_ON = [('keep', 'apps/terminal-api/app/bucket.py', r'def keep\('), ('read_ahead', 'apps/terminal-api/app/bucket.py', r'def read_ahead\('),
            ('retried', 'apps/terminal-api/app/bucket.py', r'def retried\('), ('manifests_ahead', 'apps/terminal-api/app/bucket.py', r"'manifests_ahead'"),
            ('state_read_failed', 'apps/terminal-api/app/bucket.py', r"'state_read_failed'"), ('bucket_retry', 'apps/terminal-api/app/bucket.py', r"'bucket_retry'"),
            ('grant_slow', 'apps/terminal-api/app/main.py', r"'grant_slow'"), ('tx(records=True)', 'apps/terminal-api/app/store.py', r'synchronous_commit = off'),
            ('VISITS', 'apps/edge-bff/terminal/src/data/live.ts', r'const VISITS = '), ('upToDate', 'apps/edge-bff/terminal/src/data/liveFeed.ts', r'\bupToDate\('),
            ('switchTo', 'apps/edge-bff/terminal/src/main.ts', r'\bswitchTo\('), ('ml.open.ask', 'apps/edge-bff/shared/opening-ask.ts', r"'ml\.open\.ask'"),
            ('/terminal-app/?perf=1', 'apps/edge-bff/terminal/src/app/perf.ts', r'perf=1')]


@pytest.mark.parametrize('name,path,text', LEANS_ON, ids=[n for n, _, _ in LEANS_ON])
def test_what_it_leans_on_is_still_there(name, path, text):
    assert f'`{name}`' in ROAD, f'section 7 no longer says {name}: take it out of LEANS_ON'
    assert re.search(text, (ROOT / path).read_text()), f'{path} no longer has {name}: rewrite what PAGE_PERFORMANCE.md section 7 says of it'


def test_the_agents_are_sent_to_it():
    assert '`PAGE_PERFORMANCE.md` section 7' in (ROOT / 'AGENTS.md').read_text()
    assert '`PAGE_PERFORMANCE.md` section 7' in (ROOT / 'PAGE_LOAD_ARCHITECTURE.md').read_text()
