"""A measurement, not a test (EXEC-SYNC-15DES step 3: what each control of the Terminal does for a visitor and a Free
account). Run by hand with EDGE_MEASURE_OUT set; writes a JSON file."""
import dataclasses, json, os
import pytest
playwright = pytest.importorskip('playwright.sync_api')
from e2e_people import CHROMIUM, Live, browser_context, sign_in, terminal_drawn  # noqa: E402
from test_guest_browser import CONTACT  # noqa: E402
from test_principal import make_user  # noqa: E402

OUT = os.environ.get('EDGE_MEASURE_OUT')
LIST = '''() => {
  const seen = [], vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    return r.width > 3 && r.height > 3 && s.visibility !== 'hidden' && s.display !== 'none' && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth };
  for (const e of document.querySelectorAll('button, [role=button], [role=tab], [role=menuitem], [role=option], select, input, a[href], summary, label.switch, .seg-pill > *')) {
    if (!vis(e) || e.disabled) continue;
    const r = e.getBoundingClientRect();
    seen.push({ id:e.id || '', tag:e.tagName.toLowerCase(), cls:(e.className && e.className.baseVal === undefined ? String(e.className) : '').slice(0, 60),
      text:(e.getAttribute('aria-label') || e.title || e.innerText || e.value || '').trim().replace(/\\s+/g, ' ').slice(0, 50),
      x:Math.round(r.left + r.width / 2), y:Math.round(r.top + r.height / 2) });
  }
  return seen }'''
STATE = '''() => JSON.stringify([document.querySelectorAll('*').length, [...document.querySelectorAll('[aria-pressed=true],[aria-selected=true],.on,.active,[open]')].length,
  document.body.className, document.activeElement && document.activeElement.id])'''


def box(page):
    d = page.locator('[role=dialog], dialog[open]')
    return d.first.inner_text()[:90].replace('\n', ' | ') if d.count() else ''


def measure(page, who, out):
    frame = page.frame_locator('iframe.terminal-frame')
    f = next(fr for fr in page.frames if fr != page.main_frame and 'terminal-app' in fr.url)
    controls = f.evaluate(LIST)
    for k, c in enumerate(controls):
        if k:
            page.reload()
            assert terminal_drawn(page)[0]
            f = next(fr for fr in page.frames if fr != page.main_frame and 'terminal-app' in fr.url)
        now = f.evaluate(LIST)
        same = next((n for n in now if (n['id'], n['text'], n['tag']) == (c['id'], c['text'], c['tag'])), None)
        if not same:
            out.append({**c, 'who': who, 'result': 'gone after reload'}); continue
        before, path = f.evaluate(STATE), page.evaluate('() => location.pathname')
        el = page.locator('iframe.terminal-frame').bounding_box()
        try:
            page.mouse.click(el['x'] + same['x'], el['y'] + same['y'])
        except Exception as e:  # noqa: BLE001
            out.append({**c, 'who': who, 'result': f'click failed {type(e).__name__}'}); continue
        page.wait_for_timeout(700)
        asked = box(page)
        after = f.evaluate(STATE) if not f.is_detached() else 'detached'
        moved = page.evaluate('() => location.pathname')
        inner = []
        if not asked and after != before and after != 'detached':
            newer = [n for n in f.evaluate(LIST) if not any((n['id'], n['text'], n['x'], n['y']) == (o['id'], o['text'], o['x'], o['y']) for o in now)]
            inner = [{'id': n['id'], 'text': n['text'], 'tag': n['tag'], 'cls': n['cls']} for n in newer[:40]]
        out.append({**c, 'who': who, 'result': 'box' if asked else 'left to ' + moved if moved != path else 'changed' if after != before else 'nothing',
                    'box': asked, 'opened': inner})


@pytest.mark.skipif(not OUT, reason='a measurement run by hand (EDGE_MEASURE_OUT)')
def test_measure(settings, store, monkeypatch):
    on = Live(dataclasses.replace(settings, site='live', guests_enabled=True, orc_url='', orc_key='', upgrade_contact=CONTACT), store, monkeypatch)
    on.terminal.apply_header = True
    user = make_user(store, 'free_measure', 'a long enough password')
    with store.connect() as c:
        c.execute("""INSERT INTO edge_bff.admin_audit(action, target_user_id, after, reason)
            VALUES ('account.test_mark', %s, '{"test_account": true}', 'test')""", (user['user_id'],))
        c.execute('UPDATE edge_bff.users SET test_account = true WHERE user_id = %s', (user['user_id'],))
    out = []
    try:
        with playwright.sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=on.terminal.browser_args())
            for who in ('visitor', 'free'):
                page = browser_context(browser).new_page()
                if who == 'free':
                    sign_in(page, on, 'free_measure', 'a long enough password')
                else:
                    page.goto(on.origin + '/terminal')
                assert terminal_drawn(page)[0]
                measure(page, who, out)
            browser.close()
    finally:
        on.close()
        json.dump(out, open(OUT, 'w'), indent=1)
