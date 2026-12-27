"""ASSET_PRICE_ONBOARDING.md (EXEC-CRYPTO-PAGES UD707; the user 2026-12-25: "Dokumen ini akan dijadikan referensi kalau seandainya kita mau buat table
baru atau mau input di Postgres existing ... Agar bisa di-display di terminal") is followed step by step for the next class of assets, so what it names must be
there and what it says is missing must still be missing:

- every file and folder it names exists, every incident it cites is in ERRORS_AND_SOLUTIONS.md, every service is in PROJECT_CONTEXT.md;
- each limit of its section 5 (what only a 24-hour market has today) is still in the code. When one is built this test fails, and the row is
  taken out of the section and its step written instead;
- AGENTS.md sends an agent to it."""
import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
DOC = (ROOT / 'ASSET_PRICE_ONBOARDING.md').read_text()
APPS = {p.name for p in (ROOT / 'apps').iterdir() if p.is_dir()}
SERVICES = ['asset-price-loader', 'asset-price-cron', 'Postgres-Assets', 'asset-redis-worker', 'Redis-Assets', 'asset-publisher']


def section(number):
    return re.search(rf'^## {number}\. .*?(?=^## |\Z)', DOC, re.S | re.M).group(0)


def test_every_file_it_names_exists():
    named = {n.rstrip('/') for n in re.findall(r'`([\w./-]+)`', DOC) if '/' in n or n.endswith('.md')}
    paths = {n for n in named if n.endswith('.md') or n.split('/')[0] in ('apps', 'database', 'scripts', 'verification')}
    assert len(paths) >= 20, sorted(paths)
    assert [n for n in sorted(paths) if not (ROOT / n).exists()] == []
    looks = set(re.findall(r'`(\w+\.mjs)`', DOC))
    assert {'live_check_assets.mjs', 'live_check.mjs', 'look_check_assets.mjs', 'look_check11.mjs'} <= looks
    assert [n for n in sorted(looks) if not (ROOT / 'verification/terminal_api/terminal_look' / n).exists()] == []


def test_every_incident_it_cites_is_recorded():
    cited = set(re.findall(r'\bM(\d{3,4})\b', DOC))
    recorded = set(re.findall(r'^### M(\d{3,4}) ', (ROOT / 'ERRORS_AND_SOLUTIONS.md').read_text(), re.M))
    assert len(cited) >= 20 and sorted(cited - recorded) == []


def test_every_service_of_the_road_is_in_the_project_context():
    context = (ROOT / 'PROJECT_CONTEXT.md').read_text()
    assert [s for s in SERVICES if s not in section(1) or f'`{s}`' not in context] == []


# section 5: what a row names -> the file and the text in it that is the limit
LIMITS = {
    '`CALENDAR`': ('apps/asset-redis-worker/worker.py', r'^CALENDAR = "24/7 UTC"'),
    '`CALENDARS`': ('apps/asset-publisher/publisher.py', r"^CALENDARS = \{'24/7 UTC': \{[^{}]*\}\}"),
    "`'24/7 UTC'`": ('apps/asset-price-loader/loader.py', r"VALUES \(%s,%s,%s,%s,%s,'24/7 UTC'"),
    '`rows_of`': ('apps/asset-redis-worker/worker.py', r'buckets = \{t - t % length for t in touched\}'),
    '`utc_offset_seconds`': ('apps/asset-publisher/publisher.py', r"'utc_offset_seconds': calendar\['utc_offset_seconds'\]"),
    '`GRACE_S`': ('apps/asset-redis-worker/worker.py', r'now >= t \+ length \+ GRACE_S\b(?! \+)'),
    '`SILENT_DAYS`': ('apps/asset-price-loader/daily.py', r'^SILENT_DAYS = 3\b'),
    '`open > 0`': ('database/asset_migrations/20261224_001_asset_door.sql', r'CHECK \(open > 0\)'),
    '`cmc_id`': ('apps/asset-price-loader/loader.py', r'c\["cmc_id"\]|a\["cmc_id"\]'),
    '`LOGO_SOURCES`': ('apps/asset-publisher/publisher.py', r"^LOGO_SOURCES = \{'CRYPTO': "),
}


@pytest.mark.parametrize('name', LIMITS)
def test_a_limit_it_warns_of_is_still_there(name):
    path, text = LIMITS[name]
    assert name in section(5), f'{name} is no longer in section 5: take it out of LIMITS too'
    assert re.search(text, (ROOT / path).read_text(), re.M), \
        f'{path} no longer has the limit {name}: take its row out of section 5 of ASSET_PRICE_ONBOARDING.md, and write how the step is done now'


def test_the_price_table_still_refuses_zero():
    later = [p.name for p in (ROOT / 'database/asset_migrations').glob('*.sql') if re.search(r'DROP CONSTRAINT[^;]*(open|low|close)', p.read_text())]
    assert later == [], f'{later} changed what a price may be: section 5'


def test_the_agents_are_sent_to_it():
    assert '`ASSET_PRICE_ONBOARDING.md`' in (ROOT / 'AGENTS.md').read_text()


def test_the_checklist_has_every_step():
    steps = re.findall(r'^### Langkah (\d+)\. ', section(4), re.M)
    assert steps == [str(n) for n in range(11)]
    assert [n for n in steps if f'Langkah {n}:' not in section(7)] == []
