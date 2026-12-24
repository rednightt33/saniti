"""EXEC-REFINE-17DEC RF8/RF13 (the user 2026-12-17: UD401 "2A" one fixed colour per sector everywhere, UD419 "Setuju, jalankan"
on the swatch, the Overview's Sector Performance too): the eleven sector colours are design-system tokens, one block of the
canonical layer; the pages that @import the layer read them from their copy (their styles tests keep it equal), the Overview
carries the block as the system writes it. A page names a token from the sector's name and holds no list of sectors
(sector/src/sector-colors.ts, overview/src/model.ts sectorColor); the browser steps are sector/tests/look/refine17.mjs.
UD421 "B" (the user 2026-12-17): in the dark theme Infrastructures, Properties and Industrials take a lighter variant, the
light theme unchanged; every one of the eleven reads at least 3:1 (WCAG 1.4.11, a line or a dot) on the dark surfaces.
UD434 "B" (the user 2026-12-18): Technology (#4f46e5: 3.00:1 on the dark --surface, 2.88:1 on --surface-2, a hovered or
alternate row) takes a dark variant too, #818cf8, in the same dark block; the light theme unchanged. The 3:1 is measured on
every dark surface a sector's line, dot or swatch sits on: the page (--bg), a card or window (--surface), an alternate or
hovered row (--surface-2, --hover) and a selected row (--sel).
UD507 "C" (the user 2026-12-19: "C aight", EXEC-REFINE-17DEC RF42): the dark theme's surfaces one step lighter (page #141414,
card #212121, alternate #282828, hovered #2f2f2f, selected #363636) so cards stand out; Financials, Consumer Cyclicals and Basic
Materials then read under 3:1 on a hovered or selected row and take a dark variant too, in the same block."""
import re
from pathlib import Path

EDGE = Path(__file__).resolve().parents[1]
SYSTEM = EDGE.parents[1] / '.claude/skills/edge-design-system/assets/edge-canonical.css'
UD419 = {'financials': '#0070f3', 'infrastructures': '#17348c', 'properties-real-estate': '#7928ca', 'energy': '#f5a623',
         'consumer-cyclicals': '#d6409f', 'basic-materials': '#a16207', 'consumer-non-cyclicals': '#65a30d', 'healthcare': '#0891b2',
         'industrials': '#475569', 'technology': '#4f46e5', 'transportation-logistic': '#e8590c'}
UD421 = {'infrastructures': '#7d9bff', 'properties-real-estate': '#bf7af0', 'industrials': '#94a3b8'}
UD434 = {'technology': '#818cf8'}
UD507 = {'financials': '#4c95ff', 'consumer-cyclicals': '#e46ab5', 'basic-materials': '#ca8a04'}
DARK = {**UD421, **UD434, **UD507}
SURFACES = ('bg', 'surface', 'surface-2', 'hover', 'sel')
SPEC = SYSTEM.parent / 'spec-v1.2.css'
DARK_SEL = ':root.dark,:root[data-theme="dark"]{--sec-'


def block(css):
    i = css.index(':root{--sec-financials:')
    return css[i:css.index('}', i) + 1]


def dark_block(css):
    i = css.index(DARK_SEL)
    return css[i:css.index('}', i) + 1]


def luminance(hexv):
    c = [int(hexv[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    c = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


def contrast(a, b):
    la, lb = luminance(a), luminance(b)
    return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)


def dark_surfaces():
    """the dark theme's surfaces as spec v1.2 writes them: --bg (the page), --surface (cards, windows), --surface-2 (an
    alternate or hovered row, a track), --hover (a row under the pointer) and --sel (a selected row)"""
    css = SPEC.read_text()
    i = css.index(':root.dark,:root[data-theme="dark"]{')
    blk = css[i:css.index('}', i)]
    return {k: v for k, v in re.findall(r'--(surface-2|surface|bg|hover|sel):(#[0-9a-f]{6})', blk)}


def test_the_system_holds_the_eleven_approved_colours():
    toks = dict(re.findall(r'--sec-([a-z-]+):(#[0-9a-f]{6})', block(SYSTEM.read_text())))
    assert toks == UD419


def test_every_copy_and_the_overview_hold_the_block():
    b = block(SYSTEM.read_text())
    for p in sorted(EDGE.glob('*/src/styles/edge-canonical.css')) + [EDGE / 'overview/src/styles/overview.css']:
        assert b in p.read_text(), p.relative_to(EDGE)


def test_the_pages_name_the_token_from_the_name_and_hold_no_list():
    rule = "toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')"
    for rel in ('sector/src/sector-colors.ts', 'overview/src/model.ts'):
        text = (EDGE / rel).read_text()
        assert rule in text and '--sec-' in text, rel
    # no page code writes a sector's colour itself (a picked stock's colour may not take one either: it would read as that sector)
    for p in list((EDGE / 'sector/src').rglob('*.ts')) + list((EDGE / 'overview/src').rglob('*.ts')):
        text = p.read_text().lower()
        for hexv in [*UD419.values(), *DARK.values()]:
            assert hexv not in text, f'{p.relative_to(EDGE)} writes {hexv}'


def test_the_dark_theme_gives_four_sectors_their_lighter_variant():
    css = SYSTEM.read_text()
    assert dict(re.findall(r'--sec-([a-z-]+):(#[0-9a-f]{6})', dark_block(css))) == DARK
    # the block follows the light one, so it wins in the dark theme (same layer, a more specific selector)
    assert css.index(DARK_SEL) > css.index(':root{--sec-financials:')


def test_every_copy_and_the_overview_hold_the_dark_block():
    b = dark_block(SYSTEM.read_text())
    for p in sorted(EDGE.glob('*/src/styles/edge-canonical.css')) + [EDGE / 'overview/src/styles/overview.css']:
        assert b in p.read_text(), p.relative_to(EDGE)


def test_every_sector_reads_at_least_3_to_1_on_the_dark_surfaces():
    css = SYSTEM.read_text()
    dark = {**dict(re.findall(r'--sec-([a-z-]+):(#[0-9a-f]{6})', block(css))), **dict(re.findall(r'--sec-([a-z-]+):(#[0-9a-f]{6})', dark_block(css)))}
    surf = dark_surfaces()
    assert set(surf) == set(SURFACES) and surf['surface'] == '#212121' and surf['surface-2'] == '#282828', surf   # UD507 C
    low = {f'{k} on --{s}': round(contrast(v, c), 2) for k, v in dark.items() for s, c in surf.items() if contrast(v, c) < 3}
    assert not low, low
    # the three UD421 names read under 3:1 with their light colour (why they have a dark variant) and well over it now (5:1 on
    # the card since UD507's lighter card)
    for k in UD421:
        assert contrast(UD419[k], surf['surface']) < 3 <= 5 < contrast(UD421[k], surf['surface']), k
    # UD507: the three light colours fall under 3:1 on a hovered or selected row of the lighter dark theme; their dark variants
    # read 4:1 or more on every dark surface
    for k, v in UD507.items():
        assert min(contrast(UD419[k], surf[x]) for x in ('hover', 'sel')) < 3, k
        assert min(contrast(v, c) for c in surf.values()) >= 4, k
    # UD434: Technology read 3.00:1 on --surface and under 3:1 on a hovered row; its dark variant reads 6:1 or more on --surface
    # and over 5:1 on every dark surface
    t = 'technology'
    assert contrast(UD419[t], surf['surface-2']) < 3 and contrast(UD419[t], surf['hover']) < 3, t
    assert contrast(UD434[t], surf['surface']) > 5 and min(contrast(UD434[t], c) for c in surf.values()) > 4, t   # 6 and 5 on UD434's darker surfaces
