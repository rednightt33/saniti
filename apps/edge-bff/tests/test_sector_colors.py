"""EXEC-REFINE-17DEC RF8/RF13 (the user 2026-12-17: UD401 "2A" one fixed colour per sector everywhere, UD419 "Setuju, jalankan"
on the swatch, the Overview's Sector Performance too): the eleven sector colours are design-system tokens, one block of the
canonical layer; the pages that @import the layer read them from their copy (their styles tests keep it equal), the Overview
carries the block as the system writes it. A page names a token from the sector's name and holds no list of sectors
(sector/src/sector-colors.ts, overview/src/model.ts sectorColor); the browser steps are sector/tests/look/refine17.mjs."""
import re
from pathlib import Path

EDGE = Path(__file__).resolve().parents[1]
SYSTEM = EDGE.parents[1] / '.claude/skills/edge-design-system/assets/edge-canonical.css'
UD419 = {'financials': '#0070f3', 'infrastructures': '#17348c', 'properties-real-estate': '#7928ca', 'energy': '#f5a623',
         'consumer-cyclicals': '#d6409f', 'basic-materials': '#a16207', 'consumer-non-cyclicals': '#65a30d', 'healthcare': '#0891b2',
         'industrials': '#475569', 'technology': '#4f46e5', 'transportation-logistic': '#e8590c'}


def block(css):
    i = css.index(':root{--sec-financials:')
    return css[i:css.index('}', i) + 1]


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
        for hexv in UD419.values():
            assert hexv not in text, f'{p.relative_to(EDGE)} writes {hexv}'
