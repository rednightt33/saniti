"""Read-only screenshots of the beta's Terminal for a design proposal (the user 2026-12-09: "Cek dulu di beta ... panel
sebelah kanan, kemudian lihat indikator FL, Institution versus Retail"). Signed in as the admin with edge-bff's dev variables
read into memory only (verification/screener/live_candles_dev.py credentials); nothing saved to the account: the indicator
list is set in this browser's storage only. Usage: python3 verification/terminal_api/beta_terminal_shots.py <out dir> [TICKER]"""
import json
import sys
import time
from pathlib import Path

sys.path.append(str(Path(__file__).resolve().parents[1] / 'screener'))
import live_candles_dev as L  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
TICKER = sys.argv[2] if len(sys.argv) > 2 else 'BBRI'


class Args:
    base_url = None


base, login, password = L.credentials(Args)
L.SECRETS.update(x for x in (password,) if x)
IND = [{'def': 'FL34', 'params': {}}]
with sync_playwright() as pw:
    b = pw.chromium.launch()
    ctx = b.new_context(viewport={'width': 1600, 'height': 960}, device_scale_factor=1)
    p = ctx.new_page()
    p.goto(base + '/')
    p.wait_for_timeout(1500)
    if p.locator('#auth-login').count():
        p.locator('#auth-login').fill(login); p.locator('#auth-password').fill(password)
        p.keyboard.press('Enter'); p.wait_for_timeout(4000)
    del password
    p.add_init_script(f"try {{ localStorage.setItem('ml.symbol', {json.dumps(TICKER)}); if (!sessionStorage.getItem('fl34')) {{ sessionStorage.setItem('fl34', '1'); localStorage.setItem('ml.ind.v1', {json.dumps(json.dumps(IND))}) }} }} catch (e) {{}}")
    p.goto(base + '/terminal'); p.wait_for_timeout(15000)
    p.screenshot(path=str(OUT / 'beta-terminal.png'))
    fr = next((f for f in p.frames if 'terminal-app' in f.url), None)
    info = {'frames': [f.url[:80] for f in p.frames]}
    if fr:
        info['panels'] = fr.evaluate("() => [...document.querySelectorAll('.rp-sec, .rp-card, [data-panel], .rp h3, .rp-h')].slice(0, 30).map(e => (e.className || '') + ' | ' + (e.textContent || '').trim().slice(0, 60))")
        info['inds'] = fr.evaluate("() => [...document.querySelectorAll('.ind-row')].map(r => r.dataset.def + ' ' + r.textContent.trim().slice(0, 80))")
    if fr:
        if fr.locator('#rpExpand').is_visible():
            fr.locator('#rpExpand').click(); p.wait_for_timeout(4000)
        p.screenshot(path=str(OUT / 'beta-terminal-panel.png'))
        if fr.locator('#brokerPanel').count():
            fr.locator('#brokerPanel').screenshot(path=str(OUT / 'beta-panel.png'))
        info['sections'] = fr.evaluate("() => [...document.querySelectorAll('#brokerPanel .st')].map(s => s.dataset.sec + ' ' + (s.hidden ? 'hidden' : 'shown') + ' ' + Math.round(s.getBoundingClientRect().height))")
    print(json.dumps(info, indent=1)[:3000])
    b.close()
