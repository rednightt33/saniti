"""ERRORS M851, UI_TABLES_LAYOUT.md L8 (the user 2026-12-17: "apabila icon ada di dalam badge, maka harus dipastikan
alignment horizontally dan vertically"): every icon of the shell's rail sits in the middle of its button when the button is
drawn selected (its badge: a rounded box with a fill), within 1 px across and down. Measured with the known-slop probe's
own kind (docs/known-slop/probe/measure.mjs, KS-34: each SVG shape's box on the screen against the badge's), each button
drawn selected in turn, so a new rail icon drawn off its box's middle fails here. Needs EDGE_TEST_POSTGRES_URL and Chromium."""
import os
from pathlib import Path

import pytest

from test_watchlist_page import CHROMIUM, configured, signed_in_page

MEASURE = (Path(__file__).resolve().parents[3] / 'docs/known-slop/probe/measure.mjs').read_text(encoding='utf-8')


@pytest.mark.skipif(not os.path.exists(CHROMIUM), reason='no Chromium')
def test_every_rail_icon_sits_in_the_middle_of_its_selected_button(settings, store):
    playwright = pytest.importorskip('playwright.sync_api')
    from test_screener import serve
    local, stop = serve(configured(settings), store)
    try:
        with playwright.sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=['--no-sandbox'])
            try:
                page = signed_in_page(browser, local, viewport={'width': 1440, 'height': 900})
                page.locator('.side-nav button.nav-alerts').wait_for()
                page.wait_for_timeout(600)
                fn = MEASURE.replace('export function measure', 'function measure')
                got = page.evaluate(f'''() => {{ {fn}
                  const buttons = [...document.querySelectorAll('.side-nav button')], off = [];
                  for (const b of buttons) {{
                    const had = b.classList.contains('active'); b.classList.add('active');
                    for (const r of measure({{}}).filter(r => r.cls === 'KS-34'))
                      if (!off.some(x => x.at === r.at && x.text === r.text)) off.push(r);
                    if (!had) b.classList.remove('active');
                  }}
                  return {{ n: buttons.length, off }} }}''')
                assert got['n'] >= 10, got                                  # the rail is there, every tab measured
                assert got['off'] == [], got['off']
            finally:
                browser.close()
    finally:
        stop()
