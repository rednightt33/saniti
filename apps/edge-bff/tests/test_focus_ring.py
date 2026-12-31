"""The EDGE round of 2026-11-27 (EXEC.md EXEC-DESIGN-SYSTEM, decisions 12-14 of the design system's canonical layer): the
focus ring (UD75 "1a", scope "1A"), the contrast of the grey and the tags (UD73 "4A") and the touch hit areas (UD72
"3A"), on every EDGE page but the Terminal (the user's "Terminal jangan disentuh"; it keeps its own look). The focus ring
reaches the Terminal since 2026-12-16 (EXEC-TERMINAL-REFINE R25, UD292: "yes, ini penting for consistency"): the last block
below; the contrast and touch rules (12, 14) still do not.

- Every page entry (the production entry and every test build's) runs shared/focus-modality.ts, and the shell's
  static/edge-boot.js writes the same attribute from the same events: the kind of the last input on <html>.
- Every page's style sheets define --focus-ring, transparent under data-modality="pointer", and no focus rule paints a
  ring in blue: the old blue (#0070f3, var(--blue), #2563eb, the details tabs' #557499/#9dbbe1) is gone from every
  :focus, :focus-visible and :focus-within rule's outline and box-shadow.
- --text-3 is #6b6b6b light and #a0a0a0 dark (#8a8a8a until UD507 C, the user 2026-12-19, lightened with the dark surfaces)
  wherever a page defines it, and the tag ink tokens are defined.
- The pages that hold spec v1.2 inside their own CSS carry the canonical layer's touch block as the system writes it.
The browser check of the same rules: verification/edge_states/round2_focus_contrast.mjs."""
import re
from pathlib import Path

EDGE = Path(__file__).resolve().parents[1]
SYSTEM = EDGE.parents[1] / '.claude/skills/edge-design-system/assets'
EXEMPT = {'terminal': 'the user\'s standing rule "Terminal jangan disentuh": the Terminal keeps its own look and states; its '
                      'focus ring is held by its own block at the end (UD292), its contrast and touch (rules 12, 14) not at all'}
PAGES = sorted(p.parent.name for p in EDGE.glob('*/vite.config.ts') if p.parent.name not in EXEMPT)
# the style sheets each page's entry imports (its own, the design system's copies it @imports)
SHEETS = {page: sorted((EDGE / page / 'src/styles').glob('*.css')) for page in PAGES}


def laid_out_as(page):
    """The sheets of another page that this one's own sheets import (the Strategy Monitor is laid out as Pattern Scan and holds no copy of the
    design system): the pages they belong to."""
    return sorted({m for p in SHEETS[page] for m in re.findall(r"@import '\.\./\.\./\.\./(\w+)/src/styles/", p.read_text()) if m != page})


for _page in PAGES:
    SHEETS[_page] = SHEETS[_page] + [q for other in laid_out_as(_page) for q in SHEETS[other] if q not in SHEETS[_page]]
EMBEDDING = ['overview/src/styles/overview.css', 'watchlist/src/styles/watchlist.css', 'radar/src/styles/radar.css',
             'screener/src/styles/screener.css', 'backtest/src/styles/design.css']
BLUE = re.compile(r'var\(--blue[,)]|#0070f3|#2563eb|#557499|#9dbbe1|var\(--accent,#2563eb\)', re.I)
RULE = re.compile(r'([^{}]+)\{([^{}]*)\}')


def entries(page):
    return [p for p in (EDGE / page / 'src/main.ts', EDGE / page / 'tests/fixture/main.ts', EDGE / page / 'tests/smoke/main.ts') if p.is_file()]


def blue_focus_rules(css):
    """(selector, body) of every rule whose selector names a focus state and whose outline or box-shadow is blue"""
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    out = []
    for sel, body in RULE.findall(css):
        if not re.search(r':focus|\.is-focus', sel):
            continue
        for decl in body.split(';'):
            if re.match(r'\s*(outline|outline-color|box-shadow)\s*:', decl) and BLUE.search(decl):
                out.append((sel.strip()[-120:], decl.strip()))
    return out


def test_the_pages_are_found():
    assert set(PAGES) >= {'overview', 'watchlist', 'radar', 'sector', 'screener', 'backtest', 'admin'}, PAGES


def test_every_page_entry_writes_the_kind_of_the_last_input():
    for page in PAGES:
        found = entries(page)
        assert found, page
        for p in found:
            assert re.search(r"^import '(\.\./)+shared/focus-modality\.ts';", p.read_text(), re.M), f'{p.relative_to(EDGE)} does not import shared/focus-modality.ts'


def test_the_shell_writes_the_same_attribute_from_the_same_events():
    shared = (EDGE / 'shared/focus-modality.ts').read_text()
    boot = (EDGE / 'static/edge-boot.js').read_text()
    assert "MODALITY = 'modality'" in shared and 'root.dataset.modality' in boot
    for text in (shared, boot):
        assert re.search(r"""addEventListener\(['"]pointerdown['"].*?, true\)""", text), text[:80]
        assert re.search(r"""addEventListener\(['"]keydown['"].*?, true\)""", text), text[:80]
        assert re.search(r'ctrlKey.*altKey.*metaKey', text, re.S)


def test_every_page_defines_the_ring_and_clears_it_after_a_pointer():
    for page in PAGES + ['static']:
        css = (EDGE / 'static/index.html').read_text() if page == 'static' else '\n'.join(p.read_text() for p in SHEETS[page])
        assert re.search(r'--focus-ring:\s*var\(--text-3\)', css), page
        assert re.search(r'\[data-modality="pointer"\][^{]*\{--focus-ring:transparent\}', css), page


def test_no_focus_rule_draws_a_blue_ring():
    for page in PAGES:
        for p in SHEETS[page]:
            if p.name == 'spec-v1.2.css':
                # the user's spec, held verbatim (its blue :focus-visible and .btn.is-focus): the canonical layer, a later
                # layer the same pages load after it, replaces both rules (asserted below)
                assert (p.parent / 'edge-canonical.css').is_file(), p
                continue
            assert not blue_focus_rules(p.read_text()), (str(p.relative_to(EDGE)), blue_focus_rules(p.read_text()))
    assert not blue_focus_rules((EDGE / 'static/index.html').read_text())
    canonical = (SYSTEM / 'edge-canonical.css').read_text()
    assert not blue_focus_rules(canonical)
    assert ':focus-visible{outline:2px solid var(--focus-ring);outline-offset:2px}' in canonical
    assert '.btn.is-focus{outline:2px solid var(--text-3);outline-offset:2px}' in canonical
    assert '@layer edge-canonical {' in canonical


def test_the_self_test_sees_a_blue_ring():
    assert blue_focus_rules('.x:focus-visible{outline:2px solid var(--blue);outline-offset:2px}')
    assert blue_focus_rules('.x:focus-visible{box-shadow:inset 0 0 0 2px var(--blue)}')
    assert blue_focus_rules('.a,.x:focus-visible{outline:2px solid var(--blue,#0070f3)}')
    assert not blue_focus_rules('.x:focus-visible{outline:2px solid var(--focus-ring)}')
    assert not blue_focus_rules('.x:hover{border-color:var(--blue)}')
    assert not blue_focus_rules('.x:focus-visible{outline:2px solid var(--blue-tag)}')


def test_fields_never_take_the_ring():
    field = ':is(input:not([type=checkbox],[type=radio],[type=range],[type=color],[type=file],[type=button],[type=submit],[type=reset],[type=image]),select,textarea):focus-visible{outline:none}'
    assert field in (SYSTEM / 'edge-canonical.css').read_text()
    for rel in EMBEDDING:
        assert field in (EDGE / rel).read_text(), rel


def test_the_shells_fields_take_the_field_state_never_a_ring():
    """Check 2 EW2-1 (decisions 8 and 13, UD75): the logged-in shell's fields (a settings select or input, the compare
    search, a search box, any text field) take the field state the rest of EDGE uses, their line gone and the soft shadow
    in its place, never the old 3 px grey ring; a checkbox, radio or range takes the keyboard's grey ring. The browser
    check: round2_focus_contrast.mjs, "the logged-in shell's fields take the field state"."""
    css = (EDGE / 'static/index.html').read_text()
    for sel in ('.search:focus-within', '.settings-select select:focus,.settings-input:focus', '.compare-search>div:focus-within',
                'input:not([type=checkbox],[type=radio],[type=range],[type=color],[type=file],[type=button],[type=submit],[type=reset],[type=image]):focus-visible, textarea:focus-visible'):
        m = re.search(re.escape(sel) + r'\s*\{([^{}]*)\}', css)
        assert m, sel
        assert 'border-color: transparent' in m.group(1) and 'box-shadow: var(--shadow' in m.group(1), sel
        assert not re.search(r'0 0 0 [2-9]px', m.group(1)), sel
    # the inner field of a field box draws nothing of its own
    assert re.search(r'\.search input:focus-visible, \.compare-search input:focus-visible \{\s*border-color: transparent;\s*box-shadow: none;', css)
    assert re.search(r'input:is\(\[type=checkbox\],\[type=radio\],\[type=range\],\[type=color\],\[type=file\]\):focus-visible \{\s*outline: 2px solid var\(--focus-ring\);', css)
    assert '.settings-select select:focus-visible,.settings-input:focus-visible' not in css


def test_the_grey_reads_four_and_a_half_to_one_everywhere():
    def values(css):
        return set(re.findall(r'--text-3:\s*(#[0-9a-f]{6})', css, re.I))
    canonical = (SYSTEM / 'edge-canonical.css').read_text()
    assert values(canonical) == {'#6b6b6b', '#a0a0a0'}
    for rel in EMBEDDING + ['backtest/src/styles/backtest.css']:
        assert values((EDGE / rel).read_text()) <= {'#6b6b6b', '#a0a0a0'}, rel
    assert values((EDGE / 'static/index.html').read_text()) == {'#6b6b6b', '#a0a0a0'}
    for rel in EMBEDDING + [str(SYSTEM / 'edge-canonical.css')]:
        css = Path(rel).read_text() if rel.startswith('/') else (EDGE / rel).read_text()
        assert re.search(r'--green-tag:#087855;\s*--red-tag:#c92535;\s*--blue-tag:#0064d8;\s*--amber-tag:#ad5009', css), rel


def test_the_pages_that_hold_spec_v12_carry_the_touch_block_as_the_system_writes_it():
    canonical = (SYSTEM / 'edge-canonical.css').read_text()
    block = re.search(r'@media \(pointer:coarse\)\{\n.*?\n\}\n', canonical, re.S).group(0)
    assert '.seg button' in block and '.switch::before' in block and '--hit-x' in block
    for rel in EMBEDDING:
        text = (EDGE / rel).read_text()
        assert '@layer edge-canonical {\n' + block + '}' in text, rel
    for page in ('admin', 'sector'):
        assert (EDGE / page / 'src/styles/edge-canonical.css').read_text() == canonical, page



# ---- the Terminal (EXEC-TERMINAL-REFINE R25, UD292, the owner 2026-12-16: "yes, ini penting for consistency") ----------
# Its keyboard focus is the one grey ring of the rest of EDGE (design system rule 13), owned by one rule in terminal.css: a
# control with no focus rule takes it, a control's own rule only places it (outline-offset) or draws it with
# var(--focus-ring) where an outline cannot show. The browser check (every control reached with Tab in the page and its
# windows, menus and dialogs): verification/terminal_api/terminal_look/look_check11.mjs, step "R25".
TERMINAL = EDGE / 'terminal'
TERMINAL_SHEETS = sorted((TERMINAL / 'src').rglob('*.css'))
# the Terminal's blues (its --accent and --blue are #0070f3, the reference's --blue #3861e8) besides the pages' own
TERMINAL_BLUE = re.compile(BLUE.pattern + r'|var\(--accent[,)]|#3861e8|#1e53e5|rgba?\(\s*0\s*,\s*112\s*,\s*243', re.I)
OWNER = ':focus-visible{outline:2px solid var(--focus-ring);outline-offset:1px}'
# a field's own focus state (design system rule 8, the Terminal's fields as they were: EXEC-UI-CONSISTENCY S "Kolom cari
# saja"): its 1 px grey line, its box's lift or its error, never a ring of the keyboard's
FIELD_STATES = {
    'input:where(:not([type=checkbox],[type=radio],[type=range],[type=color],[type=file],[type=button],[type=submit],[type=reset],[type=image])):focus-visible,select:focus-visible':
        'the fields\' 1 px grey line, as before R25',
    '.side select:focus-visible,.side input:focus-visible': 'the right panel\'s fields, the same line',
    '.im-search:focus-within': 'the Indicators window\'s search box lifts (its field has no line)',
    '.idlg .idlg-in.bad:focus': 'a field with a wrong value keeps its red',
    '.mc-ivl-in:focus': 'the multi-chart interval field (lab): its box\'s line and lift',
}


def terminal_focus_marks(css):
    """(selector, property, value, problem) of every declaration of a Terminal focus rule that draws a line, a ring or a
    stroke that is not the keyboard's grey ring: blue anywhere; or an outline, box-shadow or stroke in another colour
    than var(--focus-ring), unless it is none, the selected state's soft shadow or a field's own state"""
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    out = []
    for sel, body in RULE.findall(css):
        sel = ' '.join(sel.split())
        if not re.search(r':focus', sel):
            continue
        for decl in body.split(';'):
            m = re.match(r'\s*(outline|outline-color|box-shadow|stroke|border(?:-\w+)*-color|border|background(?:-color)?)\s*:\s*(.+?)\s*$', decl, re.S)
            if not m:
                continue
            prop, val = m.group(1), m.group(2)
            if TERMINAL_BLUE.search(val):
                out.append((sel[-120:], prop, val, 'blue'))
            elif prop in ('outline', 'outline-color', 'box-shadow', 'stroke') and not (
                    re.fullmatch(r'none|0|transparent', val) or 'var(--focus-ring)' in val or val == 'var(--sel-shadow)'
                    or any(sel.endswith(f) for f in FIELD_STATES)):
                out.append((sel[-120:], prop, val, 'a colour of its own'))
    return out


def test_the_terminal_writes_the_kind_of_the_last_input():
    main = (TERMINAL / 'src/main.ts').read_text()
    assert re.search(r"^import '\.\./\.\./shared/focus-modality\.ts';", main, re.M), 'terminal/src/main.ts does not import shared/focus-modality.ts'
    # loaded before the first life: its listeners and its attribute live as long as the page (app/life.ts PAGE_ATTRS)
    assert main.index("shared/focus-modality.ts'") < main.index('trackLives();')
    assert "PAGE_ATTRS: readonly string[] = ['data-modality', " in (TERMINAL / 'src/app/life.ts').read_text()


def test_the_terminal_has_one_grey_ring_cleared_after_a_pointer():
    css = (TERMINAL / 'src/styles/terminal.css').read_text()
    assert re.search(r'--focus-ring:\s*var\(--text-3\)', css)
    assert re.search(r'html\[data-modality="pointer"\]\{--focus-ring:transparent\}', css)
    flat = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    assert re.search(r'(^|\n|\})' + re.escape(OWNER), flat), 'the owner rule is not unqualified'
    assert sum(1 for s in TERMINAL_SHEETS for _ in re.finditer(re.escape(OWNER), s.read_text())) == 1
    for f in FIELD_STATES:
        assert any(f in ' '.join(s.read_text().split()) for s in TERMINAL_SHEETS), f'FIELD_STATES names a rule that is gone: {f}'


def test_no_terminal_focus_rule_draws_blue_or_a_ring_of_its_own():
    assert TERMINAL_SHEETS and any(p.name == 'terminal.css' for p in TERMINAL_SHEETS)
    for p in TERMINAL_SHEETS:
        assert not terminal_focus_marks(p.read_text()), (str(p.relative_to(EDGE)), terminal_focus_marks(p.read_text()))


def test_the_terminal_self_test_sees_a_blue_or_own_ring():
    bad = ['.x:focus-visible{outline:2px solid var(--accent);outline-offset:1px}',            # the R25 defects
           '.lay-btn:focus-visible{outline:2px solid #0070f3}',
           '.im-row:focus-visible{box-shadow:inset 0 0 0 2px var(--accent)}',
           '.flow-info:focus-visible{box-shadow:0 0 0 2px rgba(0,112,243,.35)}',
           '.fdm-pt:focus-visible .dot{stroke:var(--accent)}',
           '.ind-sel:focus-within{border-color:var(--accent)}',
           '.zrs:focus-visible{outline:2px solid var(--text-3)}',                                   # grey, but its own: shows after a click
           '.cpk .cpk-sw:focus-visible{outline:2px solid var(--text)}']
    for css in bad:
        assert terminal_focus_marks(css), css
    good = ['.x:focus-visible{outline-offset:-2px}', '.x:focus-visible{outline:none}', '.x:has(input:focus-visible){outline:2px solid var(--focus-ring)}',
            '.x:focus-visible{box-shadow:inset 0 0 0 2px var(--focus-ring)}', '.x:focus{border-color:transparent;box-shadow:var(--sel-shadow)}',
            '.x:hover{border-color:var(--accent)}', '.im-search:focus-within{border-color:var(--border);box-shadow:0 6px 20px rgba(0,0,0,.14)}']
    for css in good:
        assert not terminal_focus_marks(css), css
