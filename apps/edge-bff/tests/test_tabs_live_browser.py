"""ERRORS M1171 (the user 2026-12-26: "switcihg tabs, tambah tabs jadi lebh lama juga"): several Terminal tabs of EDGE with live
prices, in the real shell. A tab that is not shown draws nothing, whatever comes over its stream; shown again it is on the newest
price at once, on the stream it had. Every open tab shares one thread, so what a hidden one draws is taken from the one that is
seen: with four coins behind a stock a change of tab took 0.7 s (4x slowed processor) in the place of 0.07.

The stream is made in the page (the answer of /api/v1/live/bars: one open daily candle, ten changes a second); no Redis."""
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
