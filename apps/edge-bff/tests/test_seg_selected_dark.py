"""EXEC-REFINE-17DEC RF4 (the user 2026-12-17: "dark theme selectornya tdk visible / buat jd fillnya putih? / berlaku untuk
semua yang seperti SS kotak merah, bukan hanya menu ADMIN"): in the dark theme the selected button of every segmented
control fills with the dark theme's ink (--text, #ededed) and its text takes --surface, at rest and under the pointer. One
rule in the design system's canonical layer (decision 3, dark); the pages that @import the layer read it from their copy
(their styles tests keep the copy equal to the system's), the pages that hold spec v1.2 inside their own CSS carry the rule
as the system writes it, outside any layer so it holds over their own light rules, and the shell's mini tabs (the Monitor's
Conversations / Pinned) take the same fill. The browser check of every page: verification/refine17/seg_dark.mjs."""
import re
from pathlib import Path

EDGE = Path(__file__).resolve().parents[1]
SYSTEM = EDGE.parents[1] / '.claude/skills/edge-design-system/assets/edge-canonical.css'
CARRY = ['overview/src/styles/overview.css', 'screener/src/styles/screener.css', 'watchlist/src/styles/watchlist.css',
         'backtest/src/styles/design.css']
COPIES = sorted(p for p in EDGE.glob('*/src/styles/edge-canonical.css'))


def dark_rule(css):
    i = css.index(':root:is(.dark,[data-theme="dark"]) .seg button:is(')
    return css[i:css.index('box-shadow:none}', i) + len('box-shadow:none}')]


def depth_at(css, i):
    """how many blocks are open at position i (comments left out)"""
    head = re.sub(r'/\*.*?\*/', lambda m: ' ' * len(m.group()), css[:i], flags=re.S)
    return head.count('{') - head.count('}')


def test_the_system_fills_the_selected_segment_with_ink_in_dark():
    rule = dark_rule(SYSTEM.read_text())
    assert 'background:var(--text);color:var(--surface);box-shadow:none' in rule
    assert ':hover{' in rule, 'the pointer over a selected button would give it the light ink again'
    for k in ('.on', '[aria-pressed="true"]', '[aria-selected="true"]', '[aria-checked="true"]'):
        assert k in rule
    # the light theme keeps the raised white
    assert re.search(r'\.seg button\.on,[^{]*\{\s*background:var\(--surface\);color:var\(--text\);box-shadow:var\(--raise\)\}', SYSTEM.read_text())


def test_every_copy_of_the_layer_holds_the_rule():
    assert len(COPIES) >= 5, COPIES
    rule = dark_rule(SYSTEM.read_text())
    for p in COPIES:
        assert rule in p.read_text(), p.relative_to(EDGE)


def test_the_pages_that_carry_spec_v1_2_carry_the_rule_outside_any_layer():
    rule = dark_rule(SYSTEM.read_text())
    for rel in CARRY:
        css = (EDGE / rel).read_text()
        assert css.count(rule) == 1, f'{rel} does not carry the rule as the system writes it'
        assert depth_at(css, css.index(rule)) == 0, f'{rel}: the rule is inside a block (a layer loses to the page\'s own light rules)'


def test_a_selected_icon_follows_the_text():
    # the Watchlist's Table / Cards icons were painted --text: on the dark ink they vanished
    css = (EDGE / 'watchlist/src/styles/watchlist.css').read_text()
    assert '.bar1 .seg button.on .ic{color:inherit}' in css


def test_the_shell_mini_tabs():
    html = (EDGE / 'static/index.html').read_text()
    assert re.search(r'html\.dark \.app \.conversation-panel \.mini-tabs button\.active,html\.dark \.app \.monitor-layout \.conversation-panel '
                     r'\.mini-tabs button\.active\{background:var\(--text\);color:var\(--surface\);box-shadow:none;\}', html)
