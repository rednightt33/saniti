"""The left menu's spacing (UD1024): the real shell at 1536 x 790, 657, 900 and 1080 with the 14 pages of the beta's admin, measured under each style of css.json, and a picture of each.
Run from apps/edge-bff as a test beside the others (it uses their fixtures: copy it to tests/ for the run); OUT holds css.json and takes the pictures; sheet.mjs lays them side by side."""
import json, os, pytest
playwright = pytest.importorskip('playwright.sync_api')
OUT = '/tmp/claude-0/s/628112421367/scratchpad/rail/'
M = '''()=>{const n=document.querySelector('.side-nav'),r=e=>{const b=e.getBoundingClientRect();return {l:e.getAttribute('aria-label')||e.className,y:+(b.top+b.height/2).toFixed(1),h:+b.height.toFixed(1)}};return {box:n.clientHeight,all:n.scrollHeight,top:[...n.querySelectorAll(':scope>button')].map(r),low:[...n.querySelectorAll('.side-actions button')].map(r)}}'''
def test_rail(settings, store):
    from e2e_people import CHROMIUM
    from test_screener import serve
    os.makedirs(OUT, exist_ok=True)
    local, stop = serve(settings, store)
    css = json.load(open(OUT + 'css.json'))
    try:
        with playwright.sync_playwright() as pw:
            b = pw.chromium.launch(executable_path=CHROMIUM, headless=True, args=['--no-sandbox'])
            page = b.new_context(viewport={'width': 1536, 'height': 790}, device_scale_factor=2).new_page()
            def patch(route):
                r = route.fetch(); t = r.text(); assert t.count('const navShown = ([, r]) =>') == 1
                n = t.index('const navShown = '); e = t.index('\n', n); route.fulfill(response=r, body=t[:n] + "const navShown = ([, r]) => !['backtest', 'screener'].includes(r);" + t[e:])
            page.route('**/edge-app.js*', patch)
            page.goto(local.origin + '/monitor'); page.locator('#auth-login').fill('owner'); page.locator('#auth-password').fill('local-test-password')
            page.get_by_role('button', name='Sign In', exact=True).click()
            page.locator('.side-nav button.nav-strategy_monitor').click(); page.wait_for_url(local.origin + '/strategy_monitor'); page.wait_for_timeout(1200)
            for k, c in css.items():
                h = page.evaluate("c=>{let s=document.getElementById('zz');if(!s){s=document.createElement('style');s.id='zz';document.head.append(s)}s.textContent=c;document.querySelector('.side-nav').scrollTop=0}", c)
                for vh in (790, 657, 900, 1080):
                    page.set_viewport_size({'width': 1536, 'height': vh}); page.mouse.move(700, 300); page.wait_for_timeout(200)
                    m = page.evaluate(M); ys = [q['y'] for q in m['top'][1:]]; lo = [q['y'] for q in m['low']]
                    print('RAIL', k, vh, 'box', m['box'], 'all', m['all'], 'top n', len(ys), 'pitch', round((ys[-1]-ys[0])/(len(ys)-1), 1), 'h', m['top'][1]['h'], '| low n', len(lo), 'pitch', round((lo[-2]-lo[0])/max(1, len(lo)-2), 1) if len(lo) > 2 else lo, 'h', m['low'][0]['h'])
                    if vh == 790: page.screenshot(path=OUT + k + '.png', clip={'x': 0, 'y': 0, 'width': 330, 'height': 790})
            page.set_viewport_size({'width': 1536, 'height': 790})
            page.evaluate("c=>{document.getElementById('zz').textContent=c}", css['B']); page.locator('.side-nav .side-account button').first.click(); page.wait_for_timeout(300)
            page.evaluate("""()=>{const m=document.querySelector('.side-account .account-menu'),a=m.querySelector('.account-admin'),add=(w,b)=>{const n=a.cloneNode(true);n.textContent=w;n.classList.remove('account-admin');m.insertBefore(n,b);return n};document.activeElement.blur();add('Settings',a);add('Dark theme',a);m.style.top=(790-m.offsetHeight-8)+'px'}""")
            page.mouse.move(700, 300); page.wait_for_timeout(200); page.screenshot(path=OUT + 'B.png', clip={'x': 0, 'y': 0, 'width': 330, 'height': 790})
            b.close()
    finally:
        stop()
