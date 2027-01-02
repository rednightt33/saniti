"""SETUP_ONBOARDING.md (EXEC-STRATEGY-ENGINE UD1177, UD1179; the user 2027-01-02: "dokumen onboarding set up yang bisa dijadikan reference (bukan SOP), known error about it. Goal: jika di baca AI lain maka setups bisa onboard as smooth as possible") is read by an agent
before it writes a rule, so what it names must be there and each limit it gives must be the one of the code."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DOC = (ROOT / 'SETUP_ONBOARDING.md').read_text()
ADDED = (ROOT / 'apps/edge-bff/app/strategy_added.py').read_text()
read = lambda p: (ROOT / p).read_text()      # noqa: E731


def section(number):
    return re.search(rf'^## {number}\. .*?(?=^## |\Z)', DOC, re.S | re.M).group(0)


def test_every_file_and_incident_it_names_is_there():
    named = {n.rstrip('/') for n in re.findall(r'`([\w./-]+)`', DOC)}
    paths = {n for n in named if n.endswith('.md') or n.split('/')[0] in ('apps', 'scripts', 'verification')}
    assert len(paths) >= 9 and [n for n in sorted(paths) if not (ROOT / n).exists()] == []
    said = set(re.findall(r'\bM\d{4}\b', DOC))
    assert len(said) >= 40 and said - set(re.findall(r'^### (M\d+) ', read('ERRORS_AND_SOLUTIONS.md'), re.M)) == set()
    assert set(re.findall(r'KS-\d+', DOC)) <= set(re.findall(r'KS-\d+', read('docs/known-slop/KNOWN_SLOP.md')))


def test_its_limits_are_those_of_the_code():
    def number(pattern, text):
        return int(re.search(pattern, text).group(1))
    assert f"{number(r'MOST_CONDITIONS = (\d+)', read('apps/asset-indicator-worker/src/alarm.ts'))} syarat" in DOC
    assert f"{number(r'^MOST_ROWS = (\d+)'.replace('^', chr(10)), ADDED)} baris di tabel" in DOC
    assert f"Nama paling panjang {number(r'TITLE_MOST, COINS_MOST = (\d+)', ADDED)} huruf" in DOC
    low, high = re.search(r"RISK = .*?\((0\.\d+), (\d+)\)", ADDED).groups()
    assert f"risk {low.replace('.', ',')} sampai {high}%" in DOC
    assert f"paling sedikit {number(r'LEAST_CI, LEAST_ABOVE = (\d+)', read('apps/edge-bff/app/counted.py'))} trade masa lalu" in DOC
    assert f"Lewat {number(r'LATE_SECONDS = (\d+)', read('apps/edge-bff/app/strategy.py')) // 60} menit" in DOC


def test_every_strategy_has_what_the_document_says_it_needs():
    about, thesis = (json.loads(read(f'apps/edge-bff/catalog/strategy_{k}.json'))['strategies'] for k in ('about', 'thesis'))
    rules = {json.loads(p.read_text())['setup'] for p in (ROOT / 'scripts/strategy/rules').glob('rp_*.json')}
    assert rules and rules <= set(about) and rules == set(thesis)
    assert {f"merah_{k}" for k in 'acde'} <= set(about)


def test_an_agent_is_sent_to_it():
    assert '`SETUP_ONBOARDING.md`' in read('AGENTS.md') and '`SETUP_ONBOARDING.md`' in read('apps/strategy-worker/README.md')
    for number in range(1, 9):
        assert section(number)
