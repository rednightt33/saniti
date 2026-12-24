"""UD245 A (the user 2026-12-14: "4A", on every EDGE page; SECTOR-QA-20261214 G-11): a table whose body rows take the focus
is one Tab stop, the arrow keys move between its rows. shared/table-rove.ts does it for the document it runs in; every page
entry (the production entry and every test build's), the Terminal's too, imports it, as they import
shared/focus-modality.ts. The browser check: sector/tests/look/windows.mjs XW-15."""
import re
from pathlib import Path

EDGE = Path(__file__).resolve().parents[1]
PAGES = sorted(p.parent.name for p in EDGE.glob('*/vite.config.ts'))
MODULE = EDGE / 'shared/table-rove.ts'


def entries(page):
    return [p for p in (EDGE / page / 'src/main.ts', EDGE / page / 'tests/fixture/main.ts', EDGE / page / 'tests/smoke/main.ts') if p.is_file()]


def test_the_pages_are_found():
    assert set(PAGES) >= {'overview', 'watchlist', 'radar', 'sector', 'screener', 'backtest', 'admin', 'terminal', 'leaderboard', 'broker_pnl', 'corp_actions', 'pattern_scan'}, PAGES


def test_every_page_entry_runs_the_table_rove():
    for page in PAGES:
        found = entries(page)
        assert found, page
        for p in found:
            assert re.search(r"^import '(\.\./)+shared/table-rove\.ts';", p.read_text(), re.M), f'{p.relative_to(EDGE)} does not import shared/table-rove.ts'


def test_the_module_starts_itself_and_keeps_the_pages_keys_first():
    src = MODULE.read_text()
    assert re.search(r"^if \(typeof window !== 'undefined'.*trackTableRove\(window\)", src, re.M), 'table-rove.ts no longer starts itself'
    # a key the page handled (preventDefault) is the page's; the Tab is seen in the capture phase, before a window's trap
    assert 'e.defaultPrevented' in src and "addEventListener('keydown', tab, true)" in src
