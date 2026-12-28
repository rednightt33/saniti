"""EXEC-REFINE-17DEC RF39 (the user 2026-12-19: "y-axis-nya itu berbenturan dengan border ... Bandingkan dengan bagaimana
TradingView mendisplay y-axis-nya."; "Ok usual 1 dan 2. Jalankaen"; ERRORS M998): every lightweight-charts chart of EDGE draws
whole price labels only (shared/lw-axis.ts). The list of charts is read from the sources, so a new page's chart is held to it
without a line here: a file that calls createChart either passes its options through wholeLabels / WHOLE_LABELS (or sets
entireTextOnly: true itself), or is a Terminal file whose charts come from the module main.ts wraps with densePriceAxes."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CALL = re.compile(r'\bcreateChart\s*\(')
RULE = re.compile(r'\bwholeLabels\s*\(|\bWHOLE_LABELS\b|entireTextOnly\s*:\s*true')
STEADY = re.compile(r'\bwholeLabels\s*\(|\bSTEADY\b|hoveredSeriesOnTop\s*:\s*false')      # ERRORS M1568: no chart changes the order of its series under the pointer
TERMINAL_WRAPPERS = {'terminal/src/ui/priceAxis.ts', 'terminal/src/data/chartTime.ts', 'terminal/src/main.ts'}


def sources():
    for app in sorted(p for p in ROOT.iterdir() if (p / 'src').is_dir()):
        for f in sorted((app / 'src').rglob('*.ts')):
            if 'node_modules' in f.parts or f.name.endswith('.test.ts') or f.name.endswith('.d.ts'):
                continue
            yield f.relative_to(ROOT).as_posix(), f.read_text(encoding='utf-8')


def problems(files):
    out = []
    for rel, text in files:
        if not CALL.search(text) or rel in TERMINAL_WRAPPERS:
            continue
        if rel.startswith('terminal/src/'):
            # the Terminal's charts come from ctx.L (main.ts: ownCharts(safeCharts(densePriceAxes(...)))): a file of its
            # own must not reach the library's createChart around it
            if re.search(r"import\s*\{[^}]*\bcreateChart\b[^}]*\}\s*from\s*['\"]lightweight-charts['\"]", text) or 'LightweightCharts.createChart' in text:
                out.append(f'{rel}: creates a chart from the library itself, around densePriceAxes (main.ts ctx.L)')
            continue
        if not RULE.search(text):
            out.append(f'{rel}: createChart without wholeLabels (shared/lw-axis.ts)')
        elif not STEADY.search(text):
            out.append(f'{rel}: createChart whose hovered series comes on top (shared/lw-axis.ts STEADY)')
    return out


def test_every_chart_draws_whole_price_labels():
    assert problems(sources()) == []


def test_the_terminal_wraps_every_chart_with_the_rule():
    axis = (ROOT / 'terminal/src/ui/priceAxis.ts').read_text(encoding='utf-8')
    assert 'WHOLE_LABELS' in axis and re.search(r'const DENSE = \{[^}]*\.\.\.WHOLE_LABELS', axis)
    assert re.search(r'L:ownCharts\(safeCharts\(densePriceAxes\(', (ROOT / 'terminal/src/main.ts').read_text(encoding='utf-8'))
    shared = (ROOT / 'shared/lw-axis.ts').read_text(encoding='utf-8')
    assert "entireTextOnly: true" in shared
    assert 'STEADY = { hoveredSeriesOnTop: false }' in shared and 'return { ...STEADY, ...o,' in shared and 'applyOptions({ ...STEADY,' in axis


def test_the_rule_catches_a_chart_without_it():
    """Self-test on made-up sources: each way of breaking the rule is caught, the right ones pass."""
    bad_page = ('backtest/src/x.ts', "import * as L from 'lightweight-charts';\nconst c = L.createChart(el, { autoSize:true });")
    good_page = ('backtest/src/y.ts', "import { wholeLabels } from '../../shared/lw-axis.ts';\nconst c = L.createChart(el, wholeLabels({}));")
    literal = ('screener/src/z.ts', "const c = createChart(el, { ...STEADY, rightPriceScale: { entireTextOnly: true } });")
    hovered = ('screener/src/w.ts', "const c = createChart(el, { rightPriceScale: { entireTextOnly: true } });")
    terminal_ok = ('terminal/src/app/a.ts', "const { L } = ctx; const c = L.createChart(host, {});")
    terminal_bad = ('terminal/src/app/b.ts', "import { createChart } from 'lightweight-charts';\nconst c = createChart(host, {});")
    got = problems([bad_page, good_page, literal, hovered, terminal_ok, terminal_bad])
    assert got == ['backtest/src/x.ts: createChart without wholeLabels (shared/lw-axis.ts)',
                   'screener/src/w.ts: createChart whose hovered series comes on top (shared/lw-axis.ts STEADY)',
                   'terminal/src/app/b.ts: creates a chart from the library itself, around densePriceAxes (main.ts ctx.L)']
