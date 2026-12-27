"""EXEC-UI-CONSISTENCY (the user 2026-12-12: "1A 3A 4 OK 5 OK 7 OK 8 OK 10 OK — Execute ini dulu"; search fields: "jangan
ada kotak hitam di dalam search bar yang mana itu bisa di type pakai keyboard"; selected tiles: "tanpa tanda, tapi shadow
saja"). The root cause of the inconsistencies was that each page wrote its own copy of a shared rule and nothing refused
it. These tests read the pages' code and refuse the copies, so the next page or change keeps the one rule:

- number formats come from shared/fmt.ts (design system rule 7): no page defines its own pct, rp, amount or price;
- table sorting comes from shared/table-sort.ts (UI_TABLES_LAYOUT.md T9): no page defines its own sortClick;
- the expand window frame comes from shared/expand-window.ts: no page keeps the old frame classes;
- no page CSS overrides the design system's field-focus tokens, and no focus rule of a typeable field or search box
  draws a dark border, an outline or a ring (rule 8);
- no selected treemap tile draws a dark border (shadow only), and no changed filter one (ERRORS M1425);
- a native checkbox, radio or range is the design system's ink one, never the browser's blue (EXEC-TERMINAL-REFINE R22).
The Terminal is outside these rules except its search fields (the user: "Kolom cari saja"; design system rule 11).
"""
import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
PAGES = ('overview', 'sector', 'watchlist', 'backtest', 'screener', 'radar', 'corp_actions', 'broker_pnl', 'leaderboard', 'pattern_scan', 'alerts')
ALL_PAGES = tuple(sorted(p.parent.name for p in ROOT.glob('*/src') if any(p.rglob('*.css'))))      # derived: a new page is in it
CANON = {'edge-canonical.css', 'spec-v1.2.css'}


def _src(page, exts):
    for p in sorted((ROOT / page / 'src').rglob('*')):
        if p.suffix in exts and p.is_file():
            yield p


def _strip_comments(text):
    return re.sub(r'/\*.*?\*/', '', text, flags=re.S)


def _rules(text):
    for m in re.finditer(r'([^{}]+)\{([^{}]*)\}', _strip_comments(text)):
        yield m.group(1).strip(), m.group(2)


@pytest.mark.parametrize('page', PAGES)
def test_number_formats_are_shared(page):
    own = re.compile(r'(?:export\s+)?(?:function\s+(pct|rp|amount|price)\s*\(|const\s+(pct|rp|amount|price)\s*=\s*\()')
    hits = [f'{p.relative_to(ROOT)}: {m.group(0)}' for p in _src(page, {'.ts'}) for m in own.finditer(p.read_text())]
    assert not hits, 'a page formats numbers with its own copy; import them from shared/fmt.ts (rule 7):\n' + '\n'.join(hits)


@pytest.mark.parametrize('page', PAGES)
def test_table_sort_is_shared(page):
    hits = [str(p.relative_to(ROOT)) for p in _src(page, {'.ts'}) if re.search(r'function\s+sortClick\b|const\s+sortClick\s*=', p.read_text())]
    assert not hits, 'a page keeps its own sort rule; use shared/table-sort.ts (T9): ' + ', '.join(hits)


@pytest.mark.parametrize('page', PAGES)
def test_expand_window_frame_is_shared(page):
    hits = [str(p.relative_to(ROOT)) for p in _src(page, {'.ts'}) if re.search(r"""['"`]fw-bd['"`]|className\s*=\s*['"`]fw-bd""", p.read_text())]
    assert not hits, 'a page builds its own expand window frame; use shared/expand-window.ts (decision 4): ' + ', '.join(hits)


@pytest.mark.parametrize('page', PAGES)
def test_focus_tokens_not_overridden(page):
    """the page's last word on the field-focus tokens is the canonical one (a page that embeds spec v1.2 carries the
    spec's own grey line first and the canonical state layer after it; Overview and Radar had a later override)"""
    want = {'border': 'transparent', 'shadow': 'var(--shadow)'}
    hits = []
    for p in _src(page, {'.css'}):
        if p.name in CANON:
            continue
        last = {}
        for sel, decl in _rules(p.read_text()):
            for k, v in re.findall(r'--focus-(border|shadow)\s*:\s*([^;}]+)', decl):
                last[k] = v.strip()
        hits += [f'{p.relative_to(ROOT)}: --focus-{k}: {v}' for k, v in last.items() if v != want[k]]
    assert not hits, 'a page CSS ends with field-focus tokens other than edge-canonical.css (rule 8):\n' + '\n'.join(hits)


FIELD = re.compile(r'(input|textarea|\.inp\b|search|srch|\.q\b|-q\b|tkq|find|fl-search|ind-search|lay-in|qf-tf)[\w\-\]\[="]*:focus')
NOT_TEXT = re.compile(r'checkbox|radio|toggle|switch|track|chk|\.cb\b|range|-x:|-b:|button')
DARK = re.compile(r'outline\s*:\s*(?!none|0\b)[^;]*\d|border(-color)?\s*:[^;]*var\(--(text|text-2|text-3|blue|navy|accent|focus-ring)\)'
                  r'|border(-color)?\s*:[^;]*#0070f3|box-shadow\s*:[^;]*(var\(--ring\)|\b0 0 0 [1-9])')


def _field_focus_offenders(path):
    out = []
    for sel, decl in _rules(path.read_text()):
        parts = [s.strip() for s in sel.split(',')]
        hit = [s for s in parts if (FIELD.search(s) or ':focus-within' in s) and not NOT_TEXT.search(s)]
        if hit and DARK.search(decl):
            out.append(f'{path.relative_to(ROOT)}: {", ".join(hit)[:90]} {{{decl.strip()[:90]}}}')
    return out


CHOSEN = re.compile(r'\.(chg|set|changed)\b')
INK_LINE = re.compile(r'border(-color)?\s*:[^;]*var\(--text\)')
INK_FILL = re.compile(r'background(-color)?\s*:[^;]*var\(--text\)')


@pytest.mark.parametrize('page', ALL_PAGES)
def test_a_changed_filter_draws_no_dark_line(page):
    """ERRORS M1425 (the user 2026-12-26: "kenapa di liquidity dan ascending triangle malah ada border hitam"): a filter or a field that
    differs from its default says so in its own words, on the border every other one has; an ink border is no state of the design
    system (a filled ink control is)."""
    hits = [f'{p.relative_to(ROOT)}: {sel[-80:]} {{{decl.strip()[:90]}}}' for p in _src(page, {'.css'}) if p.name not in CANON
            for sel, decl in _rules(p.read_text()) if CHOSEN.search(sel) and INK_LINE.search(decl) and not INK_FILL.search(decl)]
    assert not hits, 'a changed filter draws a dark border:\n' + '\n'.join(hits)


def test_every_page_draws_one_settings_icon():
    """ERRORS M1427 (the user 2026-12-26: "masa ikonnya matahari"): a settings icon is the one gear with teeth on every page, not a circle
    with rays, which reads as a sun."""
    gears = {(p.relative_to(ROOT).as_posix(), i): ' '.join(re.findall(r' d="([^"]+)"', body)) for p in sorted(ROOT.glob('*/index.html'))
             for i, body in re.findall(r'<symbol id="([\w-]*gear[\w-]*)"[^>]*>(.*?)</symbol>', p.read_text(), re.S)}
    assert len(gears) >= 3 and len(set(gears.values())) == 1, f'settings icons that differ: {sorted((k, v[:40]) for k, v in gears.items())}'


@pytest.mark.parametrize('page', PAGES)
def test_field_focus_draws_no_dark_line(page):
    hits = [h for p in _src(page, {'.css'}) if p.name not in CANON for h in _field_focus_offenders(p)]
    assert not hits, 'a focused typeable field or search box draws a dark border, an outline or a ring (rule 8):\n' + '\n'.join(hits)


def test_terminal_and_shared_search_fields_focus():
    css = (ROOT / 'terminal' / 'src' / 'styles' / 'terminal.css').read_text()
    tail = css[css.index('EXEC-UI-CONSISTENCY S'):]
    for cls in ('.fl-search', '.ind-search', '.lay-in[type=search]', '.pw-search', '#seriesSearch'):
        assert cls in tail, f'the Terminal search field {cls} lost its rule-8 focus'
    assert 'box-shadow:var(--sel-shadow)' in tail and 'outline:none' in tail
    bp = (ROOT / 'shared' / 'broker-picker.css').read_text()
    assert not _field_focus_offenders(ROOT / 'shared' / 'broker-picker.css'), bp


@pytest.mark.parametrize('page,css,sel', [
    ('leaderboard', 'leaderboard.css', r'\.tl\.on'),
    ('overview', 'overview.css', r'\.tile\.on'),
    ('sector', 'sector.css', r'\.mk-g\.on'),
])
def test_selected_treemap_tile_has_no_dark_border(page, css, sel):
    text = (ROOT / page / 'src' / 'styles' / css).read_text()
    bad = [f'{s} {{{d.strip()[:80]}}}' for s, d in _rules(text) if re.search(sel, s)
           and re.search(r'stroke\s*:\s*var\(--text\)|0 0 0 \d(\.\d)?px var\(--text\)|border[^;]*var\(--text\)', d)]
    assert not bad, 'a selected treemap tile draws a dark border; the user: "tanpa tanda, tapi shadow saja":\n' + '\n'.join(bad)


NATIVE = ('checkbox', 'radio', 'range')
DRAWS = re.compile(r"""type\s*=\s*\\?["']?(checkbox|radio|range)\b""")
IMPORT = re.compile(r"""(?:import|from)\s*['"](\.{1,2}/[^'"]+)['"]""")


def _page_files(page):
    """the page's own code and styles and every file of apps/edge-bff its code imports (a shared module, another page's
    module, a shared style sheet), followed as Vite follows relative imports"""
    seen, todo = set(), [p for p in _src(page, {'.ts', '.css'})]
    while todo:
        p = todo.pop()
        if p in seen or not p.is_file() or 'node_modules' in p.parts:
            continue
        seen.add(p)
        if p.suffix != '.ts':
            continue
        for rel in IMPORT.findall(p.read_text()):
            q = (p.parent / rel).resolve()
            for cand in (q, q.with_suffix('.ts') if not q.suffix else q, q / 'index.ts'):
                if cand.is_file() and ROOT in cand.parents and cand.suffix in ('.ts', '.css'):
                    todo.append(cand)
                    break
    return sorted(seen)


@pytest.mark.parametrize('page', PAGES)
def test_native_controls_are_ink(page):
    """EXEC-TERMINAL-REFINE R22 (found by the wave-1 sub-agent S4 2026-12-15; the user 2026-12-16: "R22-R24 OK"; KNOWN SLOP
    KS-06): the Screener's Flow multi-select drew the browser's blue checkbox (`.msel .mopt input{accent-color:var(--blue)}`)
    where the design system's is ink (spec-v1.2.css: `accent-color:var(--text)`). Every accent-color the page's styles (and
    the shared ones it imports) write is the ink, and every kind of native control its code draws (a checkbox, a radio, a
    range) has a rule for every input of that kind (`input[type=checkbox]{accent-color:var(--text)}`): an input no rule
    reaches takes the browser's blue. The probe (docs/known-slop/probe) measures the same in the browser."""
    files = _page_files(page)
    css = [p for p in files if p.suffix == '.css']
    bad = [f'{p.relative_to(ROOT)}: {s} {{accent-color:{v.strip()}}}' for p in css for s, d in _rules(p.read_text())
           for v in re.findall(r'accent-color\s*:\s*([^;}]+)', d) if v.strip() != 'var(--text)']
    assert not bad, 'a native control takes another colour than the ink (design system: accent-color var(--text)):\n' + '\n'.join(bad)
    drawn = {t for p in files if p.suffix == '.ts' for t in DRAWS.findall(p.read_text())}
    ink = {t for p in css for s, d in _rules(p.read_text()) if re.search(r'accent-color\s*:\s*var\(--text\)', d)
           for part in s.split(',') for t in NATIVE if re.fullmatch(rf"""input\[type=["']?{t}["']?\]""", part.strip())}
    missing = sorted(drawn - ink)
    assert not missing, (f'{page} draws a native {", ".join(missing)} that no rule gives the ink, so the browser draws it blue; '
                         f'add input[type={missing[0]}]{{accent-color:var(--text)}} to the page style (spec-v1.2.css line 140)')
