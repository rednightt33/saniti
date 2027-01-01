"""Before the deploy of UD1170 (the owner's own ten strategies of HYPE): a copy of the asset-indicator-worker of this commit on the real market. Reads only; prints counts and names, no prices.

1. FIELDS   every condition the AI traders' tables hold (any jsonb of the schema ai_trader but the log of their calls): the new engine refuses a field it does not know, so none of them may have one. WRONG names the ones it would refuse.
2. ROWS     the 15 rows that stand on the table and the ten new ones, asked every 5 seconds as edge-bff asks, for three minutes: errors, how long an answer takes, the memory of the process.
3. COUNT    each of the ten on every candle EDGE has (POST /v1/replay, as scripts/strategy/ai_strategy_job.py asks it).
4. LIMITS   the last days the 5-minute candles reach back: every signal of the 29 rows with its entry and its end, walked through the limits of the Setups account, without and with the ten."""
import json, os, re, subprocess, sys, threading, time, urllib.error, urllib.request
from collections import Counter
from pathlib import Path
import psycopg
sys.path.insert(0, '/job')
from app.counted import count, sums, tier      # noqa: E402
KEY, MINE = os.environ['INDICATOR_WORKER_KEY'], 'http://127.0.0.1:8099'
say = lambda *a: print('OUT', *a, flush=True)      # noqa: E731
OWN = [json.loads((Path('/job/rules') / f'rp_{n}.json').read_text()) for n in range(1, 11)]
DAYS, COIN = 56, 'CRYPTO:HYPE'


def post(base, path, body, key=('x-indicator-worker-key', KEY), timeout=280):
    return json.loads(urllib.request.urlopen(urllib.request.Request(base + path, json.dumps(body).encode(), {key[0]: key[1], 'content-type': 'application/json'}), timeout=timeout).read())


def conditions(v):
    if isinstance(v, dict):
        if isinstance(v.get('conditions'), list):
            yield from (c for c in v['conditions'] if isinstance(c, dict) and 'indicator' in c)
        for x in v.values():
            yield from conditions(x)
    elif isinstance(v, list):
        for x in v:
            yield from conditions(x)


with psycopg.connect(os.environ['DATABASE_URL'], options='-c default_transaction_read_only=on -c statement_timeout=60000') as c:
    standing = [{'id': s, 'version': v, 'name': t, 'coins': k, 'entry': e, 'hours': h} for s, v, t, k, e, h in c.execute("SELECT setup, version, title, coins, entry, hold_hours FROM edge_bff.strategy_added WHERE removed_at IS NULL AND setup LIKE 'ai%' ORDER BY setup")]
    table = c.execute("SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'ai_trader' AND data_type = 'jsonb' AND table_name <> 'call' ORDER BY 1, 2").fetchall()
    seen, held = Counter(), {}
    for t, k in table:
        bare = k == 'conditions'
        for (v,) in c.execute(psycopg.sql.SQL('SELECT DISTINCT {k} FROM ai_trader.{t} WHERE {k}::text LIKE {like}').format(k=psycopg.sql.Identifier(k), t=psycopg.sql.Identifier(t), like=psycopg.sql.Literal('%"indicator"%'))):
            for x in conditions({'conditions': v} if bare else v):
                held[json.dumps(x, sort_keys=True)] = f'{t}.{k}'; seen[f'{t}.{k}'] += 1
say('FIELDS conditions read', dict(seen), 'different', len(held)); Path('/job/held.json').write_text(json.dumps([[json.loads(k), w] for k, w in held.items()]))
W = '/job/apps/asset-indicator-worker'; node = ['node', '--experimental-strip-types', '--no-warnings=ExperimentalWarning', '--import', '../backtest-worker/loader/register.mjs']
Path(W, 'src/held_ok.ts').write_text("""import fs from 'node:fs'; import { alarmOf, KNOWS } from './alarm.ts'; const bad = new Map<string, number>(); let n = 0;
for (const [c, w] of JSON.parse(fs.readFileSync('/job/held.json', 'utf8'))) { n++; const own = c.than?.setup, a = (() => { try { return alarmOf({ id: 'x', tickers: null, timeframe: '1h', match: 'all', conditions: [c], ...(own ? { setup: { conditions: [{ indicator: 'price', output: null, compare: 'value', op: 'above', level: 1 }], within: 3 } } : {}) }) } catch (e) { return `threw ${(e as Error).message}` } })(); if (typeof a === 'string') { const k = `${w}: ${a.slice(0, 200)}`; bad.set(k, (bad.get(k) ?? 0) + 1) } }
console.log('FIELDS judged', n, 'knows', KNOWS.length, 'refused', [...bad.values()].reduce((x, y) => x + y, 0)); for (const [k, v] of [...bad].slice(0, 30)) console.log('WRONG', v, k);""")
told = subprocess.run([*node, 'src/held_ok.ts'], cwd=W, capture_output=True, text=True, timeout=120)
for line in (told.stdout or told.stderr[-900:]).splitlines():
    say(line)
if json.loads(Path('/job/params.json').read_text())['only'] == 'fields':
    print('JOB_DONE'); sys.exit(0)

mine = [{'id': r['setup'], 'version': r['version'], 'name': r['title'], 'coins': r['coins'], 'entry': r['entry'], 'hours': r['hold_hours']} for r in OWN]
w = subprocess.Popen(['node', '--max-old-space-size=256', '--single-threaded-gc', *node[1:], 'src/server.ts'], cwd=W, env={**{k: v for k, v in os.environ.items() if k != 'DATABASE_URL'}, 'PORT': '8099', 'MALLOC_ARENA_MAX': '2'}, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
threading.Thread(target=lambda: [print('LOG', q[:300].rstrip(), flush=True) for q in w.stdout if '"error"' in q or '"warn"' in q or 'rror' in q], daemon=True).start()
rss = lambda: round(int(re.search(r'VmRSS:\s+(\d+)', Path(f'/proc/{w.pid}/status').read_text()).group(1)) / 1024)      # noqa: E731
try:
    began = time.time()
    while time.time() - began < 900:
        time.sleep(10)
        try:
            if all(json.loads(urllib.request.urlopen(urllib.request.Request(f'{MINE}/v1/unusual?tf={tf}', headers={'x-indicator-worker-key': KEY}), timeout=60).read())['days'] is not None for tf in ('5m', '15m', '1h', '4h', '1D')):
                break
        except (OSError, urllib.error.HTTPError):
            pass
    say('READY after', round(time.time() - began), 's, RSS', rss(), 'MB')
    for name, rules in (('fifteen', standing), ('twenty-five', standing + mine)):
        took, most, t0, x = [], 0, time.time(), {}
        while time.time() - t0 < 180:
            z = time.time(); x = post(MINE, '/v1/setups', {'rules': rules, 'trades': [], 'since': int(z) - 3 * 86400}); took.append(1000 * (time.time() - z)); most = max(most, rss()); time.sleep(max(0, 5 - (time.time() - z)))
        s = sorted(took); say('ROWS', name, 'rows', len(x['rows']), 'errors', x['errors'], 'an answer: first', round(took[0]), 'ms, median', round(s[len(s) // 2]), 'ms, most after it', round(max(took[1:])), 'ms; RSS most', most, 'MB; fields told', len(x['fields']))
    for r in x['rows']:
        if r['setup'].startswith('rp_'):
            say('ROW', r['setup'], r['name'], 'score', r['score'], 'signal', r['signal'], '|', ' ; '.join(f"{c['ind']} {c['tf']}: {c['rule']} [{'met' if c['met'] else 'passed' if c.get('passed') else 'no reading' if c['now'] == 'no reading' else 'not'}]" for c in r['conditions']))
    for r in OWN:
        z = time.time(); got, = post(MINE, '/v1/replay', {'ticker': COIN, 'timeframe': r['entry']['timeframe'], 'cost_pct': .1, 'least_reward': 1.2, 'grid': {'stops': [1], 'times': [1.2]}, 'rules': [{'id': '1', 'entry': r['entry'], 'hours': r['hold_hours']}]})['rules']
        if 'error' in got:
            say('COUNT', r['setup'], got['error']); continue
        net = [v for _, v in got['trades']]; a = count(net); s = sums([g[-1] for g in got['grid'] if g[-1] is not None], net)
        new = [v for t, v in got['trades'] if t >= 1798675200]
        say('COUNT', r['setup'], r['title'], 'since', time.strftime('%Y-%m-%d', time.gmtime(got['since'])), 'trades', a[0], 'won', a[1], 'avg win', a[2], 'avg loss', a[3], 'a trade', a[4], 'from', a[5], 'to', a[6], 'factor', a[7], 'tier', tier(a, s), 'of them since 31 Dec', len(new), 'in', round(time.time() - z), 's', 'from 2026 on', count([v for t, v in got['trades'] if t >= 1767225600]))
    # the limits of the account
    since, risk = int(time.time()) - DAYS * 86400, lambda s, t: 1 if s.startswith('rp_') or s in ('merah_c', 'merah_d') else 2.5 if s == 'ai_163' and t in ('CRYPTO:ETH', 'CRYPTO:BTC') else 2      # noqa: E731
    def followed(base, path, body, key):      # noqa: E306
        got = post(base, path, {**body, 'since': since, 'trades': []}, key); S = got['signals']; out = []
        for k in range(0, len(S), 80):
            asks = [{'id': str(k + i), 'ticker': q['ticker'], 'setup': q['setup'], 'version': q['version'], 'signal_t': q['t'], 'atr': q['atr'], 'extreme': q['extreme'], 'held': None} for i, q in enumerate(S[k:k + 80])]
            for a in post(base, path, {**body, 'since': int(time.time()), 'trades': asks}, key)['trades']:
                q = S[int(a['id'])]
                if a.get('entry') and not a['entry'].get('too_far'):
                    e, z = a['entry'], a.get('end'); u = 1 if q['side'] == 'long' else -1; net = None if not z else 100 * (u * (z['price'] - e['price']) - .001 * (z['price'] + e['price'])) / e['price']
                    out.append((e['t'], z['t'] if z else 9e12, q['setup'], q['ticker'], None if net is None else net / (abs(e['price'] - e['stop']) / e['price'] * 100 + .2)))
        return len(S), out
    n, T = followed(MINE, '/v1/setups', {'rules': standing + mine}, ('x-indicator-worker-key', KEY)); say('LIMITS signals of the added', n, 'trades', len(T))
    try:
        m, M = followed(os.environ['STRATEGY_WORKER_URL'], '/v1/exchange', {}, ('x-strategy-worker-key', os.environ['STRATEGY_WORKER_KEY'])); say('LIMITS signals of Merah', m, 'trades', len(M)); T += M
    except Exception as e:
        say('LIMITS Merah is not in it:', type(e).__name__)
    def walk(trades, limit=6, loss=5):      # noqa: E306
        balance, day, open_, why, taken, most, full, worst = 1000, {}, [], Counter(), Counter(), 0, 0, 0
        for a, z, s, t, r in sorted(trades):
            for q in sorted(o for o in open_ if o[0] <= a):
                if q[3] is not None:
                    d = int((q[0] + 25200) // 86400); day[d] = day.get(d, 0) + q[3] * risk(q[1], q[2]) / 100 * balance
            open_ = [o for o in open_ if o[0] > a]; kind = s.split('_')[0]
            if any(o[1] == s and o[2] == t for o in open_):
                why[kind, 'already_open'] += 1; continue
            if len(open_) >= limit:
                why[kind, 'max_open'] += 1; continue
            if day.get(int((a + 25200) // 86400), 0) <= -balance * loss / 100:
                why[kind, 'day_loss'] += 1; continue
            open_.append((z, s, t, r)); taken[kind] += 1; most = max(most, len(open_)); full += len(open_) == limit; worst = max(worst, sum(risk(o[1], o[2]) for o in open_))
        return {'taken': dict(taken), 'left out': {' '.join(k): v for k, v in why.items()}, 'most open': most, 'most at risk %': worst, 'days at the loss limit': sum(v <= -50 for v in day.values())}
    say('LIMITS days', DAYS); say('LIMITS without the ten', walk([q for q in T if not q[2].startswith('rp_')])); say('LIMITS with the ten', walk(T)); say('LIMITS with the ten, no limit of trades', walk(T, 99)); say('LIMITS the ten alone', walk([q for q in T if q[2].startswith('rp_')], 99))
finally:
    w.terminate()
print('JOB_DONE')
