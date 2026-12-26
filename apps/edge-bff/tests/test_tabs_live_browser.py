"""ERRORS M1171 (the user 2026-12-26: "switcihg tabs, tambah tabs jadi lebh lama juga"): several Terminal tabs of EDGE with live
prices, in the real shell. A tab that is not shown draws nothing, whatever comes over its stream; shown again it is on the newest
price at once, on the stream it had. Every open tab shares one thread, so what a hidden one draws is taken from the one that is
seen: with four coins behind a stock a change of tab took 0.7 s (4x slowed processor) in the place of 0.07.

The stream is made in the page (the answer of /api/v1/live/bars: one open daily candle, ten changes a second); no Redis."""
import re

import pytest

from e2e_people import Live, browser_context
from test_workspace_tabs_browser import beta_chromium, needs_builds

STREAM = '''(() => { const real = window.fetch.bind(window), top = window.top; top.__sent ??= { opened: 0 };
  window.fetch = (url, init) => { const m = /\\/api\\/v1\\/live\\/bars\\?tf=(\\w+)&tickers=([^&]+)/.exec(String(url)); if (!m) return real(url, init);
    const day = 86400, b = Date.UTC(2026, 10, 14) / 1000, names = decodeURIComponent(m[2]).split(','); let seq = 1, timer; top.__sent.opened++;
    const bar = t => ({ tf: m[1], t, b, o: 1, h: 9, l: .5, c: 1 + (seq % 50) / 100, v: seq, st: 'live', seq, p: b - day, e: Date.now() / 1000 + 3600 });
    const text = new TextEncoder(), say = (c, event, data) => c.enqueue(text.encode(`event: ${event}\\ndata: ${JSON.stringify(data)}\\n\\n`));
    return Promise.resolve(new Response(new ReadableStream({
      start(c) { say(c, 'snapshot', { bars: names.map(bar), worker: true, live: true, delay_s: Object.fromEntries(names.map(t => [t, 0])) });
        timer = top.setInterval(() => { seq++; top.__sent[names[0]] = { n: seq, close: bar(names[0]).c }; try { say(c, 'bars', names.map(bar)) } catch { top.clearInterval(timer) } }, 100);
        init?.signal?.addEventListener('abort', () => { top.clearInterval(timer); try { c.error(init.signal.reason) } catch { /* ended */ } }) },
      cancel() { top.clearInterval(timer) } }), { headers: { 'content-type': 'text/event-stream' } })) } })()'''
PAGE = '''s => { const f = [...document.querySelectorAll('.ws-frame')].find(f => f.contentDocument?.getElementById('symText')?.textContent === s), w = f?.contentWindow, p = w?.__terminalLive;
    return p && !w.document.querySelector('.ml-boot') ? { on: f.classList.contains('on'), draws: p.draws, seconds: p.close.ticks, close: p.candles(1)[0].close, sent: window.__sent['CRYPTO:' + s.replace('USDT', '')] } : null }'''


@pytest.fixture
def beta(settings, store, monkeypatch):
    needs_builds()
    live = Live(settings, store, monkeypatch, multiuser=False)
    live.terminal.asset_shelf('BTC', 'AAA', 'BBB')
    yield live
    live.close()


def test_a_tab_that_is_not_shown_draws_nothing_and_comes_back_on_the_newest_price(beta):
    playwright = pytest.importorskip('playwright.sync_api')
    with playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=beta_chromium(), headless=True, args=beta.terminal.browser_args())
        try:
            ctx = browser_context(browser)
            ctx.add_init_script(STREAM)
            page = ctx.new_page()
            page.goto(beta.origin + '/monitor')
            page.locator('#auth-login').fill('owner')
            page.locator('#auth-password').fill('local-test-password')
            page.get_by_role('button', name='Sign In', exact=True).click()
            page.wait_for_function('() => window.Edge && Edge.auth !== null')

            def moving(sym):
                """the tab of `sym` is shown and draws the changes of its stream"""
                page.wait_for_function(f'([s, n]) => {{ const x = ({PAGE})(s); return x && x.on && x.draws > n }}', arg=[sym, 3], timeout=30000)

            def pick(sym):
                page.evaluate('''s => [...document.querySelectorAll('.ws-tab')].find(t => t.title.startsWith(s)).click()''', sym)

            page.evaluate("localStorage.setItem('ml.symbol', 'CRYPTO:AAA')")
            page.goto(beta.origin + '/terminal')
            moving('AAAUSDT')
            page.evaluate("document.querySelector('.ws-add').click()")
            page.evaluate("localStorage.setItem('ml.symbol', 'CRYPTO:BBB')")
            page.evaluate("[...document.querySelectorAll('.ws-pgc')].find(b => b.dataset.pick === 'terminal').click()")
            moving('BBBUSDT')

            read = lambda s: page.evaluate(PAGE, s)
            page.wait_for_timeout(300)                                   # what AAA had on its way when it was put away
            opened, away, shown = page.evaluate('__sent.opened'), read('AAAUSDT'), read('BBBUSDT')
            page.wait_for_timeout(1500)
            later, seen = read('AAAUSDT'), read('BBBUSDT')
            assert later['sent']['n'] - away['sent']['n'] >= 8, 'its stream went on'
            assert (later['draws'], later['seconds'], later['close']) == (away['draws'], away['seconds'], away['close']), (away, later)
            assert seen['draws'] - shown['draws'] >= 8, 'the tab that is seen follows its stream'

            pick('AAAUSDT')
            page.wait_for_function(f'n => {{ const x = ({PAGE})("AAAUSDT"); return x.on && x.draws > n && Math.abs(x.close - x.sent.close) < .021 }}', arg=away['draws'], timeout=5000)
            back = read('BBBUSDT')
            page.wait_for_timeout(700)
            assert abs(read('BBBUSDT')['draws'] - back['draws']) <= 1, 'and the other one rests now'
            assert page.evaluate('__sent.opened') == opened, 'a change of tab opens no stream again'
        finally:
            browser.close()


# ---- UD715, UD720 (the user 2026-12-26): the price in the tabs is the live price ----------------------------------------------
STRIP = '''(() => { if (window !== window.top) return; const real = window.fetch.bind(window); window.__strip = { asked: [], price: {}, status: 200, writes: 0 };
  const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'edge-workspace-tabs') window.__strip.writes++; return set.call(this, k, v) };
  window.fetch = (url, init) => { const m = /\\/api\\/v1\\/live\\/bars\\?tf=D&for=tabs&tickers=([^&]+)/.exec(String(url)); if (!m) return real(url, init);
    const S = window.__strip, day = 86400, b = Date.UTC(2026, 10, 14) / 1000, names = decodeURIComponent(m[1]).split(','); let seq = 1, timer; S.asked.push(names.join(','));
    if (S.status !== 200) return Promise.resolve(new Response('', { status: S.status }));
    const bar = t => ({ tf: 'D', t, b, o: 1, h: 9, l: .5, c: S.price[t] = 3 + (seq % 40) / 100, v: seq, st: 'live', seq, p: b - day, e: null });
    const text = new TextEncoder(), say = (c, event, data) => c.enqueue(text.encode(`event: ${event}\\ndata: ${JSON.stringify(data)}\\n\\n`));
    return Promise.resolve(new Response(new ReadableStream({ start(c) { say(c, 'snapshot', { bars: names.map(bar) });
        timer = setInterval(() => { seq++; try { say(c, 'bars', names.map(bar)) } catch { clearInterval(timer) } }, 200);
        init?.signal?.addEventListener('abort', () => { clearInterval(timer); try { c.error(init.signal.reason) } catch { /* ended */ } }) }, cancel() { clearInterval(timer) } }), { headers: { 'content-type': 'text/event-stream' } })) } })()'''
# every frame of `ms`: what the tab of `sym` shows and what its chart's label shows; `off` how long the two were ever apart
WATCH = '''([sym, ms]) => new Promise(done => { const from = performance.now(), seen = new Set(); let off = 0, apart = 0, was = from, rolls = 0, stray = 0;
    const tab = [...document.querySelectorAll('.ws-tab')].find(t => t.querySelector('b')?.textContent === sym), width = tab.offsetWidth, el = tab;
    const f = [...document.querySelectorAll('.ws-frame')].find(f => f.contentDocument?.getElementById('symText')?.textContent === sym);
    const step = () => { const now = performance.now(), px = tab.querySelector('.ws-px'), text = px.textContent, c = f.contentWindow.__terminalLive?.candles(1)[0]?.close;
      seen.add(text); if (px.querySelector('.ws-was')) rolls++;
      if (Number(text) !== +c.toFixed(8)) { off += now - was; apart = Math.max(apart, off) } else off = 0; was = now;
      if (!tab.isConnected || tab.offsetWidth !== width) stray++;
      if (now - from < ms) requestAnimationFrame(step); else done({ texts: seen.size, apart, rolls, stray, change: tab.querySelector('.ws-ch').textContent, stale: !!tab.querySelector('.ws-stale') }) }; step() })'''


def test_the_price_in_the_tabs_is_the_live_price(beta):
    """The tab that is shown says the price of its chart's own label, digit by digit (way 8) and without being made again; the tab behind it
    follows one stream of the strip's own while its page draws nothing; no price writes the browser's copy of the tabs or asks a stream again."""
    playwright = pytest.importorskip('playwright.sync_api')
    with playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=beta_chromium(), headless=True, args=beta.terminal.browser_args())
        try:
            ctx = browser_context(browser)
            ctx.add_init_script(STREAM)
            ctx.add_init_script(STRIP)
            page = ctx.new_page()
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(beta.origin + '/monitor')
            page.locator('#auth-login').fill('owner')
            page.locator('#auth-password').fill('local-test-password')
            page.get_by_role('button', name='Sign In', exact=True).click()
            page.wait_for_function('() => window.Edge && Edge.auth !== null')

            def moving(sym):
                page.wait_for_function(f'([s, n]) => {{ const x = ({PAGE})(s); return x && x.on && x.draws > n }}', arg=[sym, 3], timeout=30000)
            page.evaluate("localStorage.setItem('ml.symbol', 'CRYPTO:AAA'); localStorage.setItem('edge-terminal-pins', JSON.stringify({ tabs: true }))")
            page.goto(beta.origin + '/terminal')
            moving('AAAUSDT')
            alone = page.evaluate(WATCH, ['AAAUSDT', 1500])
            assert page.evaluate('__strip.asked') == [], 'one Terminal tab: its page says its price, no stream of the strip'
            assert alone['texts'] >= 6 and alone['apart'] < 60 and alone['rolls'] > 5 and alone['stray'] == 0, alone
            # a coin 27 to 31 % down: its name is longer than a share's, and both figures stand beside it (ERRORS M1175)
            assert re.fullmatch(r'[▲▼] \d\d\.\d\d%', alone['change'])
            assert page.evaluate("[...document.querySelectorAll('.ws-tab.on [data-hide]')].map(x => x.hidden)") == [False, False]

            page.evaluate("document.querySelector('.ws-add').click()")
            page.evaluate("localStorage.setItem('ml.symbol', 'CRYPTO:BBB')")
            page.evaluate("[...document.querySelectorAll('.ws-pgc')].find(b => b.dataset.pick === 'terminal').click()")
            moving('BBBUSDT')
            page.wait_for_function("() => __strip.asked.length && __strip.price['CRYPTO:AAA']", timeout=5000)
            page.wait_for_timeout(400)
            price = "s => [...document.querySelectorAll('.ws-tab')].find(t => t.querySelector('b')?.textContent === s).querySelector('.ws-px').textContent"
            rest, asked, writes = page.evaluate(PAGE, 'AAAUSDT'), page.evaluate('__strip.asked'), page.evaluate('__strip.writes')
            assert asked[-1] == 'CRYPTO:AAA,CRYPTO:BBB'
            behind = page.evaluate("s => new Promise(done => { const seen = new Set(), t0 = performance.now(), go = () => { seen.add((" + price + ")(s)); performance.now() - t0 < 1500 ? requestAnimationFrame(go) : done([...seen]) }; go() })", 'AAAUSDT')
            assert len(behind) >= 5 and all(3 <= float(x) < 3.4 for x in behind), behind
            assert page.evaluate(PAGE, 'AAAUSDT')['draws'] == rest['draws'], 'its page rests'
            shown = page.evaluate(WATCH, ['BBBUSDT', 1200])
            assert shown['apart'] < 60 and shown['stray'] == 0 and 1 <= float(page.evaluate(price, 'BBBUSDT')) < 1.5, ('the shown tab takes its chart alone', shown)

            # a change of tab: no stream is made again; the one that comes to the front is its chart's price, the one behind the strip's
            page.evaluate("[...document.querySelectorAll('.ws-tab')].find(t => t.title.startsWith('AAAUSDT')).click()")
            page.wait_for_function(f'() => Number(({price})("AAAUSDT")) < 1.6 && Number(({price})("BBBUSDT")) >= 3', timeout=5000)
            assert page.evaluate('__strip.asked') == asked
            quiet = page.evaluate('__strip.writes')
            page.wait_for_timeout(1500)
            assert page.evaluate('__strip.writes') - quiet <= 1 and quiet - writes < 6, 'a price is no change of the tabs'
            # read as one figure, whatever is on its way: the old digit is never text
            assert page.evaluate("(() => { const px = document.querySelector('.ws-tab.on .ws-px'); return [px.textContent === px.getAttribute('aria-label'), /^\\d\\.\\d+$/.test(px.textContent)] })()") == [True, True]
            assert errors == []
        finally:
            browser.close()


def test_an_account_without_the_live_prices_asks_the_strip_stream_once(beta):
    playwright = pytest.importorskip('playwright.sync_api')
    with playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=beta_chromium(), headless=True, args=beta.terminal.browser_args())
        try:
            ctx = browser_context(browser)
            ctx.add_init_script(STREAM)
            ctx.add_init_script(STRIP + ";if (window === window.top) window.__strip.status = 403")
            page = ctx.new_page()
            page.goto(beta.origin + '/monitor')
            page.locator('#auth-login').fill('owner')
            page.locator('#auth-password').fill('local-test-password')
            page.get_by_role('button', name='Sign In', exact=True).click()
            page.wait_for_function('() => window.Edge && Edge.auth !== null')
            page.evaluate("localStorage.setItem('ml.symbol', 'CRYPTO:AAA')")
            page.goto(beta.origin + '/terminal')
            page.wait_for_selector('.ws-tab.on .ws-px', timeout=30000)
            page.evaluate("document.querySelector('.ws-add').click()")
            page.wait_for_function('() => __strip.asked.length === 1', timeout=5000)
            page.evaluate("document.querySelector('.ws-add').click()")
            page.wait_for_timeout(2600)
            assert page.evaluate('__strip.asked.length') == 1
        finally:
            browser.close()
