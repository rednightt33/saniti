"""EXEC-CRYPTO-PAGES T3 on Railway, read-only: the live bars a coin's chart gets, against TradingView at the same moment.

A job of scripts/onboarding/run_job.sh with edge-bff's own code (app/) and asset-redis-worker's (worker.py, its TradingView reader) as extras and
EDGE_ASSET_REDIS_URL as edge-bff has it, so Redis-Assets is read as the sites' read-only user:

  RUN_JOB_EXTRA_VARS='EDGE_ASSET_REDIS_URL=${{edge-bff.EDGE_ASSET_REDIS_URL}}' scripts/onboarding/run_job.sh verification/asset_door/t3_live_check.py \\
    <params.json> <log> apps/edge-bff/app apps/edge-bff/catalog apps/asset-redis-worker/worker.py <requirements.txt: edge-bff's lines and websockets==15.0.1>

params.json: {"assets": ["CRYPTO:BTC", ...], "pairs": {"CRYPTO:BTC": "BINANCE:BTCUSDT", ...}, "seconds": 40, "stored_through": "2026-12-25"}
Each asset and timeframe: the stream's snapshot and changes (live_prices.events, what GET /api/v1/live/bars sends) end as TradingView's own bars, closed ones
equal, the open one within what traded between the two readings; the bars are a chain from the last stored day on; the delay is 0. Prints VERDICT."""
import asyncio
import calendar
import json
import os
import statistics
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import worker as w  # noqa: E402
from app.live_prices import AssetHub, events  # noqa: E402

P = json.load(open('params.json'))
TFS = ('5m', '30m', 'D')
DAY = 86400
bad = []


async def allowed():
    return True


async def listen(hub, asset, tf, out):
    async for text in events([(hub, [asset])], 'check', tf, [asset], 0, allowed, seconds=P['seconds']):
        if 'data: ' not in text:
            continue
        data, event = json.loads(text.split('data: ', 1)[1]), text.split('event: ', 1)[1].split('\n')[0]
        if event == 'snapshot':
            out['snapshots'] += 1
            out.update(delay=data['delay_s'][asset], live=data['live'], worker=data['worker'], first=len(data['bars']), bytes=len(text))
        for bar in data['bars'] if event == 'snapshot' else data if event == 'bars' else ():
            held = out['bars'].get(bar['b'])
            if held is None or bar['seq'] >= held['seq']:
                out['bars'][bar['b']] = bar
        if event == 'bars':
            out['changes'] += 1
            out['lag'].append(time.time() - max(b['seq'] for b in data) / 1e6)


async def tradingview(pairs):
    """{asset: {open: values}} of the last 5m bars, one anonymous connection, as the worker reads them."""
    got = {}
    sessions = {f'cs_check{i}': w.Asset(a, s) for i, (a, s) in enumerate(pairs.items())}
    async with w.connect(w.URL, origin=w.ORIGIN, max_size=8 * 1024 * 1024) as ws:
        await w.subscribe(ws, sessions)
        end = time.time() + 20
        while len(got) < len(sessions) and time.time() < end:
            for m in w.messages(await asyncio.wait_for(ws.recv(), 15)):
                if m.startswith('~h~'):
                    await ws.send(w.frame(m))
                    continue
                m = json.loads(m)
                if m.get('m') == 'timescale_update' and 's1' in m['p'][1]:
                    got[sessions[m['p'][0]].asset_id] = dict(x for x in (w.point(b['v']) for b in m['p'][1]['s1']['s']) if x)
    return got


async def main():
    hub = AssetHub(os.environ['EDGE_ASSET_REDIS_URL'])
    run = asyncio.create_task(hub.run())
    for _ in range(100):
        if hub.connected:
            break
        await asyncio.sleep(.1)
    print('OUT connected', hub.connected)
    outs = {(a, tf): dict(bars={}, changes=0, snapshots=0, lag=[]) for a in P['assets'] for tf in TFS}
    listening = asyncio.gather(*(listen(hub, a, tf, o) for (a, tf), o in outs.items()))
    await asyncio.sleep(P['seconds'] - 12)
    truth = await tradingview({a: P['pairs'][a] for a in P['assets']})
    await listening
    refused = []
    for command in (('HSET', 'asset:venues', 'x', 'y'), ('PUBLISH', 'asset:live', 'x'), ('KEYS', '*'), ('CONFIG', 'GET', '*')):
        try:
            await hub.client.execute_command(*command)
        except Exception as e:  # noqa: BLE001 - its class is what is checked
            refused.append(type(e).__name__)
    if refused != ['NoPermissionError'] * 4:
        bad.append(f'the reader may do more than read: {refused}')
    stored = calendar.timegm(time.strptime(P['stored_through'], '%Y-%m-%d'))
    for (a, tf), o in outs.items():
        length = {'5m': 300, '30m': 1800, 'D': DAY}[tf]
        bars = [o['bars'][b] for b in sorted(o['bars'])]
        source = truth.get(a) or {}
        if not bars or not source:
            bad.append(f'{a} {tf}: bars {len(bars)}, TradingView {len(source)}')
            continue
        # the hand-off (data/liveFeed.ts joinPart): the bars after the stored day are a chain from it
        after = [b for b in bars if b['b'] >= stored + DAY]
        chain = bool(after) and after[0]['p'] is not None and after[0]['p'] < stored + DAY and all(y['p'] == x['b'] for x, y in zip(after, after[1:]))
        # closed bars whole in TradingView's answer, against the sum of its 5m bars
        parts = lambda b: [source[t] for t in range(b, b + length, 300) if t in source]  # noqa: E731
        whole = [b for b in bars if b['st'] == 'closed' and b['b'] >= min(source) and b['b'] >= stored]
        off = [b['b'] for b in whole if parts(b['b']) and w.merge(parts(b['b']))[:4] != (b['o'], b['h'], b['l'], b['c'])]
        last, now = bars[-1], w.merge(parts(bars[-1]['b']) or [(0, 0, 0, 0, 0)])
        near = last['o'] == now[0] and abs(last['c'] / now[3] - 1) < .003 if now[3] else False
        ok = chain and o['delay'] == 0 and o['live'] and len(off) <= max(1, len(whole) // 200) and near and time.time() - last['b'] < length + 900
        if not ok:
            bad.append(f'{a} {tf}: chain {chain} delay {o["delay"]} live {o["live"]} off {len(off)} of {len(whole)} near {near}')
        print(f'OUT {a} {tf} snapshot={o["first"]} bars {o["bytes"]} bytes, joined after {P["stored_through"]}: {len(after)}, closed compared {len(whole)} differ {len(off)}, '
              f'open bar close {last["c"]} TradingView {now[3]}, changes {o["changes"]}, lag ms {round(1000 * statistics.median(o["lag"]), 1) if o["lag"] else None}, ok {ok}')
    run.cancel()
    await asyncio.gather(run, return_exceptions=True)
    await hub.aclose()
    print('VERDICT', 'PASS' if not bad else 'FAIL', json.dumps(bad))
    return 1 if bad else 0


sys.exit(asyncio.run(main()))
