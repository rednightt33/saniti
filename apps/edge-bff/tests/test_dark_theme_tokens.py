"""EXEC-REFINE-17DEC RF42 (the user 2026-12-19: "Most of the cards kurang jelas atau kurang terlihat ... Semuanya juga kena
impact. Saya minta nanti untuk dipropose bagaimana meskipun kita menggunakan tema gelap, tapi visually ini masih nyaman";
UD507 "C aight"): the dark theme's surfaces are one step lighter so a card stands out from its page. The values live in the
design system (.claude/skills/edge-design-system/assets/spec-v1.2.css, edge-canonical.css) and in every page CSS that carries
the tokens itself; the list of those files is read from the sources (every dark block that defines --surface), so a page
that copies the tokens later is held to it without a line here."""
import re
from pathlib import Path

EDGE = Path(__file__).resolve().parents[1]
SYSTEM = EDGE.parents[1] / '.claude/skills/edge-design-system/assets'
WANT = {'bg': '#141414', 'surface': '#212121', 'surface-2': '#282828', 'hover': '#2f2f2f', 'sel': '#363636',
        'border': '#3f3f3f', 'border-2': '#4b4b4b', 'text': '#f0f0f0', 'text-2': '#c8c8c8'}
BLOCK = re.compile(r'([^{}]*)\{([^{}]*)\}')
DARK = re.compile(r'\.dark\b|\[data-theme="dark"\]')


def files():
    yield from sorted(SYSTEM.glob('*.css'))
    for f in sorted(EDGE.rglob('*')):
        rel = f.relative_to(EDGE).as_posix()
        if f.suffix not in ('.css', '.html') or 'node_modules' in f.parts or '/dist' in '/' + rel or re.match(r'static/[a-z_]+-app', rel):
            continue
        yield f


def dark_values(text):
    for sel, body in BLOCK.findall(text):
        # a dark block: its selector names the dark theme outside a :not(...) (":root:not(.dark) .x" is a light-only rule)
        if not DARK.search(re.sub(r':not\([^)]*\)', '', sel)) or 'data-market' in sel:   # data-market: an opt-in up/down pair
            continue
        # the theme's token blocks (they set --surface): not a palette of one part's own (the Monitor's AI replies) or print
        if not re.search(r'--surface\s*:', body):
            continue
        for name, val in re.findall(r'--([a-z0-9-]+)\s*:\s*([^;}]+)', body):
            if name in WANT:
                yield name, val.strip().lower()


def test_every_dark_block_holds_the_lighter_surfaces():
    seen, bad = 0, []
    for f in files():
        for name, val in dark_values(f.read_text(encoding='utf-8', errors='ignore')):
            seen += 1
            if val != WANT[name]:
                bad.append(f'{f.name}: --{name} {val} (want {WANT[name]})')
    assert seen >= 9 * 10 and bad == [], bad          # the system and its page copies, the Overview, Backtest, the shell...


def contrast(a, b):
    def lum(h):
        v = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
        v = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in v]
        return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]
    x, y = lum(a), lum(b)
    return (max(x, y) + 0.05) / (min(x, y) + 0.05)


def test_a_card_stands_out_and_the_text_reads():
    assert contrast(WANT['surface'], WANT['bg']) >= 1.12 and contrast(WANT['border'], WANT['bg']) >= 1.7
    for s in ('bg', 'surface', 'surface-2', 'hover', 'sel'):
        assert contrast('#a0a0a0', WANT[s]) >= 4.5 and contrast(WANT['text-2'], WANT[s]) >= 4.5, s
