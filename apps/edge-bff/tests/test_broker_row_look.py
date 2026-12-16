"""EXEC-TERMINAL-REFINE R9 (the user 2026-12-15: "Kita akan gunakan opsi 1 ya, dalam hal bagaimana nama broker di-show ini
skopnya hanyalah untuk menu-menu kalau kita menambahkan broker saja. Jadi cek juga module2 lain"): one look of a broker row
in every menu that adds brokers, the Terminal's broker filter (option 1, UD166). The Terminal's own lists keep the filter's
rules (terminal.css .fl-opt, .fl-dot, .fl-nm, .fl-list.grid; box A's list shares those selectors); the other pages read
shared/broker-row.css. This test fails when the shared values leave the Terminal's: the class colours, the dot, the code's
weight, the name's size, grey and cut, the row's padding, gap and size, and the two columns; and when an add-broker menu
stops writing the shared row."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TERMINAL = (ROOT / 'terminal' / 'src' / 'styles' / 'terminal.css').read_text()
SHARED = (ROOT / 'shared' / 'broker-row.css').read_text()


def rules(css):
    """selector -> its declarations (property -> value), later rules over earlier ones, comments left out"""
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    out = {}
    for sel, body in re.findall(r'([^{}]+)\{([^{}]*)\}', css):
        decl = dict((k.strip(), v.strip()) for k, v in (d.split(':', 1) for d in body.split(';') if ':' in d))
        for s in sel.split(','):
            out.setdefault(' '.join(s.split()), {}).update(decl)
    return out


T, S = rules(TERMINAL), rules(SHARED)


def test_the_class_dot_is_the_terminals():
    assert {k: T['.fl-dot'][k] for k in ('width', 'height', 'border-radius', 'background')} == {k: S['.brow-dot'][k] for k in ('width', 'height', 'border-radius', 'background')}
    for k in ('inst', 'ret', 'mixed', 'niche'):
        assert T[f'.fl-dot.k-{k}']['background'] == S[f'.brow-dot.k-{k}']['background'], k


def test_the_code_the_name_and_the_row_are_the_terminals():
    assert T['.fl-opt.mono span']['font-weight'] == S['.brow-code']['font-weight']
    for k in ('font-style', 'color', 'font-size', 'white-space', 'overflow', 'text-overflow', 'min-width'):
        assert T['.fl-opt .fl-nm'][k] == S['.brow-nm'][k], k
    for k in ('padding', 'border-radius', 'font-size'):
        assert T['.fl-opt'][k] == S['.brow'][k], k
    assert T['.fl-pop.fl-br .fl-opt']['gap'] == S['.brow']['gap']


def test_two_columns_as_the_terminals_filter():
    assert T['.fl-list.grid']['grid-template-columns'] == S['.brow-grid']['grid-template-columns'] == '1fr 1fr'
    assert S['.brow-grid']['align-content'] == 'start'   # a list of a fixed height does not stretch its rows
    assert S['.brow']['min-width'] == '0'      # a long name is cut in its column, never widens it
    # box A's list in the Terminal shares the filter's own rules (no copy of them)
    assert '.btp-grid' in T and T['.btp-grid'] == T['.fl-list.grid']
    assert T['.btp-o.btp-b .fl-nm'] == T['.fl-opt .fl-nm']


def test_every_add_broker_menu_writes_the_shared_row():
    reads = {
        'shared/broker-picker.ts': 'brokerRow(b, dots)',                 # the Brokers window (Broker P&L, Leaderboard)
        'screener/src/broker-pick.ts': 'brokerRow(b, dots())',           # the Screener's picker
        'backtest/src/brokerfield.ts': 'brokerRow(b, dots)',             # the Backtest's broker field
        'leaderboard/src/dialogs.ts': 'brokerRow({ code: r.c',           # the Leaderboard's Nego broker picker
        'terminal/src/app/brokerTypePicker.ts': 'class="fl-dot k-',      # the Terminal's box A (the filter's own classes)
        'broker_pnl/src/controls.ts': 'brokerRow({ code: it.v',          # UD287: the Broker P&L stock window's broker menu
    }
    for f, mark in reads.items():
        assert mark in (ROOT / f).read_text(), f
    # each page that shows one imports the shared look
    for f in ('screener/src/main.ts', 'backtest/src/main.ts', 'broker_pnl/src/main.ts', 'leaderboard/src/main.ts'):
        assert 'shared/broker-row.css' in (ROOT / f).read_text(), f


def test_the_broker_pnl_window_menu_takes_the_row():
    """UD287 (the owner 2026-12-16: "287 = OK setuju"): the stock window's broker menu (Brokers, Add to the layers) writes
    the shared row for its broker-sides, the code with the side letter, the lots held in the hover (no side-coloured tag in
    the row), two columns on the left; its list shows whole 28 px rows (256 = 4 + 9 x 28; stacked 172 = 4 + 6 x 28)"""
    src = (ROOT / 'broker_pnl' / 'src' / 'controls.ts').read_text()
    assert "class=\"pk-r brow\" title=" in src and "' brow-grid'" in src
    assert 'it.sub].filter(Boolean)' in src                     # the lots held go into the hover
    css = rules((ROOT / 'broker_pnl' / 'src' / 'styles' / 'broker_pnl.css').read_text())
    assert css['.pk-r.brow']['display'] == 'flex' and css['.pk-r.brow']['min-height'] == '28px'
    raw = (ROOT / 'broker_pnl' / 'src' / 'styles' / 'broker_pnl.css').read_text()
    assert re.search(r'^\.pk-list\{height:256px;', raw, re.M)      # the desktop list (rules() reads the media rules over it)
    stacked = re.search(r'@media \(max-width:760px\)\{.*?\.pk-list\{height:(\d+)px\}', raw, re.S)
    assert stacked and (int(stacked.group(1)) - 4) % 28 == 0, stacked and stacked.group(1)
