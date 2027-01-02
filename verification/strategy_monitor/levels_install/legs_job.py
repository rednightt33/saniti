"""Reads only, and no trade of Paper's: the engines that run asked about made-up trades on the real candles of the last days, each moved at made-up moments, as edge-bff asks about a trade a person moved (EXEC UD1179, before the owner's
own move: criterion F6). What `answer_of` of the running version makes of their answers stands beside a walk of this file over the candles the page draws: the levels that held in each candle, the stop before the target in one."""
import json, os, random, sys, types, urllib.request
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
for name, has in (('backtest', ('accepts_gzip',)), ('principal', ('LIVE', 'Principal', 'beta_only')), ('shell_files', ()), ('telegram_alerts', ('SIGNALS',))):
    m = types.ModuleType('app.' + name); [setattr(m, k, type(k, (), {})) for k in has]; sys.modules['app.' + name] = m
import app; [setattr(app, n, sys.modules['app.' + n]) for n in ('backtest', 'principal', 'shell_files', 'telegram_alerts')]
from app import strategy as S
say = lambda *a: print('OUT', *a, flush=True)
def post(url, header, key, body):
    return json.loads(urllib.request.urlopen(urllib.request.Request(url, json.dumps(body).encode(), {header: key, 'content-type': 'application/json'}), timeout=60).read())
AI = lambda path, body: post('http://asset-indicator-worker.railway.internal:8080/v1/setups' + path, 'x-indicator-worker-key', os.environ['INDICATOR_WORKER_KEY'], body)
MERAH = lambda path, body: post('http://strategy-worker.railway.internal:8080/v1/' + path, 'x-strategy-worker-key', os.environ['STRATEGY_WORKER_KEY'], body)
def candles(a):
    t, skip, out = a['t0'], dict(map(tuple, a['skip'])), []
    for i in range(a['n']):
        t += a['step'] * (1 + skip.get(i, 0)) if i else 0
        out.append((t, a['o'][i], a['h'][i], a['l'][i], a['c'][i]))
    return out
def walk(C, t, closes):
    """the plain count: candle by candle with the levels that hold in it. `closes`: the stop is read at the close of each hour (Merah), else at a touch"""
    q, e0, until = 1 if t['side'] == 'long' else -1, S.secs(t['entry_at']), S.secs(t['until_at']); legs = [(e0, t['stop'], t['target']), *t['moves']]
    for i, (at, o, h, l, c) in enumerate(C):
        if at < e0: continue
        stop, target = [x[1:] for x in legs if x[0] <= at][-1]; bad, good = (l, h) if q > 0 else (h, l); end = at + 300
        worst = lambda v: min(o, v) if q > 0 else max(o, v); best = lambda v: max(o, v) if q > 0 else min(o, v)
        if not closes and at >= until: return at, 'stop' if q * (o - stop) <= 0 else 'target' if q * (o - target) >= 0 else 'time', o      # an AI's goes out at the first price from its time limit on, Merah's at the close of the candle that reaches it
        if t['emergency'] is not None and q * (bad - t['emergency']) <= 0: return end, 'emergency', worst(t['emergency'])
        if not closes and q * (bad - stop) <= 0: return end, 'stop', worst(stop)
        if target is not None and q * (good - target) >= 0: return end, 'target', best(target)
        if closes and (end % 3600 == 0 or i + 1 < len(C) and C[i + 1][0] // 3600 != at // 3600) and q * (c - stop) < 0: return end, 'stop', c
        if closes and end >= until: return end, 'time', c
    return None
rng, good, bad, kinds, moved_end = random.Random(20270102), 0, [], {}, 0
def tried(name, ask, C, ticker, closes, n):
    global good, moved_end
    T = []
    for k in range(n):
        i = rng.randrange(20, len(C) - 30); e = C[i][1]; q = 1 if not closes and rng.random() < .5 else 1 if closes else -1; r = rng.uniform(.004, .02)
        t = {'trade_id': 900000 + k, 'ticker': ticker, 'setup': 'merah_a' if closes else 'ai_1', 'version': 1, 'side': 'long' if q > 0 else 'short', 'signal_at': S.when(C[i][0] - 300), 'extreme': e, 'atr': 1.0, 'entry_at': S.when(C[i][0]), 'entry': e, 'stop': e * (1 - q * r), 'target': e * (1 + q * r * rng.uniform(1.2, 4)),
             'emergency': e * (1 - q * 2 * r) if closes else None, 'close_tf': '1h' if closes else 'touch', 'until_at': S.when(C[i][0] + 300 * rng.randrange(24, 500)), 'moves': []}
        at = C[i][0]
        for _ in range(rng.randrange(0, 4)):
            j = min(i + rng.randrange(1, 60), len(C) - 2); i = j; p = C[j - 1][4]
            if C[j][0] <= at: continue
            at = C[j][0]; t['moves'].append([at, p * (1 - q * rng.uniform(.002, .02)), p * (1 + q * rng.uniform(.002, .04))])
        T.append(t)
    got = {a['id']: a for a in ask([x for t in T for x in S.asks_of(t)])}
    for t in T:
        a, w = S.answer_of(t, got), walk(C, t, closes); z = a.get('end'); mine = z and (z['t'], z['why'], z['price'])
        if a.get('error') or (mine is None) != (w is None) and not (mine and w is None and mine[0] > C[-1][0] + 300) or mine and w and (mine[:2] != w[:2] or abs(mine[2] - w[2]) > 1e-9 * w[2]): bad.append((name, t['trade_id'], a, w, len(t['moves']), t['side']))
        else: good += 1; kinds[z['why'] if z else 'runs'] = kinds.get(z['why'] if z else 'runs', 0) + 1; moved_end += bool(z and t['moves'] and z['t'] > t['moves'][0][0])
for coin in ('ETH', 'BTC', 'HYPE', 'RAY', 'PEPE', 'CVX'):
    C = candles(AI('/bars', {'ticker': 'CRYPTO:' + coin, 'to': None})); tried('ai ' + coin, lambda asks: AI('', {'since': 9e9, 'rules': [], 'trades': asks})['trades'], C, 'CRYPTO:' + coin, False, 60); say(coin, len(C), 'candles from', S.when(C[0][0]))
C = candles(MERAH('bars', {'ticker': 'CRYPTO:HYPE', 'to': None})); tried('merah HYPE', lambda asks: MERAH('exchange', {'since': 9_000_000_000, 'trades': asks})['trades'], C, 'CRYPTO:HYPE', True, 100)
say('EQUAL', good, 'OTHER', len(bad), 'ended', json.dumps(kinds), 'ended under moved levels', moved_end)
for b in bad[:6]: say('OTHER', json.dumps(b, default=str)[:600])
print('JOB_DONE')
