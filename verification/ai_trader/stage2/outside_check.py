"""EXEC-AI-TRADER stage 2: the deployed ai-gateway from the internet, as Claude's side meets it. python outside_check.py https://<domain> <file with the key of the trader install-check>
Writes rows under that trader alone. Prints sizes, times and verdicts, never the key."""
import asyncio, re, sys, time
import httpx, httpx2
from mcp import Client
from mcp.client.streamable_http import streamable_http_client

U, K, bad = sys.argv[1].rstrip('/'), open(sys.argv[2]).read().strip(), 0
H = {'Authorization': f'Bearer {K}'}


def say(ok, text):
    global bad
    bad += not ok
    print('OK ' if ok else 'BAD', text, flush=True)


ask = {'jsonrpc': '2.0', 'id': 1, 'method': 'tools/list', 'params': {}}
h = httpx.get(f'{U}/health', timeout=20)
say(h.status_code == 200 and h.json() == {'ok': True}, f'/health is open and says only {h.text}')
for name, headers in (('no key', {}), ('a wrong key', {'Authorization': 'Bearer ' + '0' * 64}), ('the key in another header', {'x-api-key': K})):
    got = [httpx.post(f'{U}/mcp', json=ask, headers=headers, timeout=20).status_code, httpx.get(f'{U}/data/history.csv?experiment=1&ticker=CRYPTO:BTC', headers=headers, timeout=20).status_code, httpx.get(f'{U}/', headers=headers, timeout=20).status_code]
    say(got == [401] * 3, f'{name}: {got}')
r = httpx.get(U.replace('https', 'http') + '/data/history.csv?experiment=1', timeout=20, follow_redirects=False)
say(r.status_code in (301, 308) or r.status_code == 401, f'over plain http: {r.status_code}, no data')


async def tools(mode):
    async with httpx2.AsyncClient(headers=H, timeout=60) as http:
        async with Client(streamable_http_client(f'{U}/mcp', http_client=http), mode=mode) as c:
            async def t(tool, /, refused=None, **a):
                b = time.time(); r = await c.call_tool(tool, a); x = r.content[0].text
                say(bool(r.is_error) == bool(refused) and (not refused or refused in x), f'{mode} {tool}: {len(x):,} characters, {1000 * (time.time() - b):.0f} ms{"; refused: " + x[-90:] if r.is_error else ""}'); return x
            n = len((await c.list_tools()).tools); say(n == 10, f'{mode}: {n} tools')
            m = await t('read_market')
            if mode == 'legacy':
                return
            coins = re.findall(r'^## (\S+):', m, re.M); say(len(coins) >= 11 and 'NOT FRESH' not in m, f'{len(coins)} coins, all fresh')
            for ticker in ('CRYPTO:BTC', 'CRYPTO:HYPE'):
                x = await t('read_sheet', ticker=ticker, timeframes=['5m', '1h', '1D']); say('NOT FRESH' not in x and 'Could not be computed' not in x, f'{ticker} whole and fresh')
            await t('list_indicators'); await t('list_indicators', indicator='dv_trap'); await t('read_recent', ticker='CRYPTO:BTC', timeframe='1h', indicators=['rsi', 'dv_funding', 'macd'], candles=200)
            x = await t('register_experiment', hypothesis='Installation check, no idea is tested here.', rules='None: this experiment only checks that the past data comes through.', tickers=['CRYPTO:BTC'], timeframe='5m', indicators=['rsi', 'dv_trap', 'dv_funding'])
            url = re.search(r'https://\S+', x).group(0); b = time.time(); f = httpx.get(url, headers=H, timeout=60); lines = f.text.splitlines()
            say(url.startswith(U) and f.status_code == 200 and len(lines) > 9000, f'history: {len(lines) - 1:,} candles, {len(f.content) // 1024:,} KB, {1000 * (time.time() - b):.0f} ms, last {lines[-1][:20]}')
            e = int(re.search(r'Experiment (\d+)', x).group(1)); say(httpx.get(url.replace('CRYPTO:BTC', 'CRYPTO:ETH'), headers=H, timeout=20).status_code == 422, 'another coin than the registered one is refused')
            await t('finish_experiment', experiment_id=e, verdict='unclear', trades=0, note='Installation check, nothing was tested.'); await t('finish_experiment', 'has a result already', experiment_id=e, verdict='supported', trades=9, note='A second result must be refused.')
            say(httpx.get(url, headers=H, timeout=20).status_code == 422, 'a finished experiment gives no data')
            await t('save_strategy', name='install_check', rules='No rules: this only checks the installation.', reason='Installation check of the gateway.', experiments=[e])
            price = float(re.search(r'Price ([\d,.]+)', await t('read_sheet', ticker='CRYPTO:BTC', timeframes=['5m'])).group(1).replace(',', ''))
            trade = dict(action='open', ticker='CRYPTO:BTC', side='long', strategy='install_check', risk_pct=1, reasons='Installation check, not a view of the market.')
            await t('submit_decision', 'below it', **trade, stop=price * 1.02); await t('submit_decision', 'at most 1%', **{**trade, 'risk_pct': 3}, stop=price * .98)
            await t('submit_decision', **trade, stop=round(price * .98, 2), target=round(price * 1.05, 2), wake_when=[dict(ticker='CRYPTO:BTC', timeframe='1h', indicator='rsi', op='crosses_below', level=40)], next_check_minutes=60)
            await t('write_note', kind='observation', text='Installation check of the gateway.'); await t('save_strategy', name='install_check', rules='No rules: this only checks the installation.', reason='The installation check is over.', retired=True)
            j = await t('read_journal'); say('install_check v2 (retired' in j and 'open long CRYPTO:BTC' in j, 'the journal holds what was done')


for mode in ('legacy', 'auto'):
    asyncio.run(tools(mode))
print('VERDICT', 'FAIL' if bad else 'PASS')
