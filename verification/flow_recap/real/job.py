"""The whole market, counted another way (EXEC UD1184, the limits written down before anything was built: 0 stocks different): where each stock's money flow stands, and who bought it since three months ago, what they paid and what they still hold.

The engine's own code (engine.ts) makes its table from the published files, on this runner and nowhere else; this file reads the same files off terminal-api itself and counts both again in plain Python, from the words of the rules and not from the code. It prints counts, the sentences of the few stocks params.json names (to be read by a person), and how much memory the work takes now and
took before (`old`: the commit before). Run by run.sh, a job of orc-test-runner that reads no database."""
import concurrent.futures as cf
import gzip
import json
import os
import resource  # noqa: F401  (wait4 gives each child's own)
import subprocess
import sys
import time
import urllib.request

API, KEY = os.environ['TERMINAL_URL'].rstrip('/') + '/api/terminal/v1', os.environ['TERMINAL_PROXY_KEY'].strip()
HERE, P = os.getcwd(), json.load(open('params.json'))
NODE = ['node', '--experimental-strip-types', '--no-warnings=ExperimentalWarning', '--import', '../backtest-worker/loader/register.mjs']


def out(**x):
    print('OUT ' + json.dumps(x, ensure_ascii=False), flush=True)


def run(tree, *args, flags=()):
    """a step of engine.ts in the tree of one commit, and the most memory its process took"""
    env = {**os.environ, 'SCREENER_TABLE_KEY': 'x' * 40, 'SCREENER_TABLE_DIR': '/tmp/x', 'SCREENER_TABLE_THREADS': '4', 'MALLOC_ARENA_MAX': '2'}
    env.pop('DATABASE_URL', None)
    began = time.monotonic()
    p = subprocess.Popen([*NODE[:1], *flags, *NODE[1:], f'{HERE}/engine.ts', *args], cwd=f'{HERE}/{tree}/apps/screener-table', env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    lines = [x.rstrip() for x in p.stdout]
    _, status, used = os.wait4(p.pid, 0)
    said = [json.loads(x[4:]) for x in lines if x.startswith('OUT ')]
    out(step=f'{tree} {args[0]}', s=round(time.monotonic() - began), peak_mb=round(used.ru_maxrss / 1e3), exit=os.waitstatus_to_exitcode(status), said=said)
    if os.waitstatus_to_exitcode(status):
        print('ERR', '\n'.join(lines[-12:])[:3000], flush=True)
        sys.exit(1)


def ask(path, body=None):
    r = urllib.request.Request(API + path, data=None if body is None else json.dumps(body).encode(), headers={'content-type': 'application/json', 'x-terminal-proxy-key': KEY})
    return json.loads(urllib.request.urlopen(r, timeout=60).read())


def files(names):
    """each of those published files, read whole"""
    for k in range(0, len(names), 16):
        links = {f['name']: f['url'] for f in ask('/xsection', {'names': names[k:k + 16]})['files']}
        with cf.ThreadPoolExecutor(8) as pool:
            yield from pool.map(lambda n: (n, json.loads(gzip.decompress(urllib.request.urlopen(links[n], timeout=90).read()))), names[k:k + 16])


STRONG, FADES, NORMAL = 3, 2, 1
WORD = {3: 'strong_buying', 2: 'buying_fades', 1: 'normal_buying', -3: 'strong_selling', -2: 'selling_eases', -1: 'normal_selling'}


def stands(days, bought, window):
    """Where a stock stands on its last candle, and for how many candles. `days`: its candles; `bought`: day -> (institutional net, retail net, all bought) in the regular market, a day with any trade at all.
    The flow of a day is the sum of the window of both nets, one less the other, over what was bought, in %. Its usual size is the average of the 120 flows before it, one standard deviation each way."""
    first = next((k for k, d in enumerate(days) if d in bought), None)
    flow = []
    for k, d in enumerate(days):
        if d not in bought or first is None or k - window + 1 < first:
            flow.append(None)
            continue
        xs = [bought.get(y, (0, 0, 0)) for y in days[k - window + 1:k + 1]]
        allb = sum(x[2] for x in xs)
        flow.append(100 * (sum(x[0] for x in xs) - sum(x[1] for x in xs)) / allb if allb else None)
    state, began, strong_before = None, None, False
    for k, v in enumerate(flow):
        past = flow[max(0, k - 120):k]
        if v is None or len(past) < 120 or None in past:
            state, began, strong_before = None, None, False
            continue
        mean = sum(past) / 120
        sd = max(0, sum((x - mean) ** 2 for x in past) / 120) ** .5
        side = 1 if v >= 0 else -1
        if state is None or (state > 0) != (side > 0):
            strong_before = False
        strong = v > mean + sd if side > 0 else v < mean - sd
        strong_before = strong_before or strong
        now = side * (STRONG if strong else FADES if strong_before else NORMAL)
        if now != state:
            began = k if state is not None else None
            state = now
    return (None, None) if state is None or flow[-1] is None else (WORD[state], None if began is None else len(flow) - began)


def answers(rows, last):
    """`rows`: (day, broker, who, bought Rp, sold Rp, bought lots, sold lots) of the regular market"""
    days, by, foreign = sorted({r[0] for r in rows}), {}, 0
    for d, b, who, bv, sv, bl, sl in rows:
        x = by.setdefault(b, {'bv': 0, 'sv': 0, 'bl': 0, 'sl': 0, 'day': {}})
        x['bv'] += bv
        x['sv'] += sv
        x['bl'] += bl
        x['sl'] += sl
        x['day'][d] = x['day'].get(d, 0) + bl - sl
    told = []
    for b, x in by.items():
        pos, top = 0, 0
        for d in days:
            pos = max(0, pos + x['day'].get(d, 0))
            top = max(top, pos)
        told.append({'b': b, 'net': x['bv'] - x['sv'], 'lots': x['bl'] - x['sl'], 'avg': x['bv'] / x['bl'] / 100 if x['bl'] else None, 'top': top, 'held': 100 * pos / top if top else 0})
    buyers = sorted((x for x in told if x['lots'] > 0), key=lambda x: (-x['lots'], x['b']))[:3]
    names = {x['b'] for x in buyers}
    left = [x for x in sorted(told, key=lambda x: (-x['top'], x['b']))[:3] if x['top'] and x['held'] < 50 and x['b'] not in names][:2]
    return [[x['b'], x['net'] / 1e9, x['avg'], None if x['avg'] is None or last is None else (last / x['avg'] - 1) * 100, int(x['held'] + .5)] for x in buyers + left]


def same(a, b):
    return a == b if a is None or b is None else abs(a - b) <= 2e-6 * max(1, abs(b))


def main():
    """the steps, one after another"""
    out(memory_mb=round(os.sysconf('SC_PAGE_SIZE') * os.sysconf('SC_PHYS_PAGES') / 1e6), cpus=os.cpu_count())
    if P.get('reuse'):
        pass
    elif P.get('old', True):
        run('old', 'build', '/tmp/old')
        run('old', 'open', '/tmp/old', flags=('--max-old-space-size=160', '--max-semi-space-size=4', '--expose-gc'))
    if not P.get('reuse'):
        run('new', 'build', '/tmp/new')
        run('new', 'open', '/tmp/new', flags=('--max-old-space-size=160', '--max-semi-space-size=4', '--expose-gc'))
        run('new', 'ask', '/tmp/new', '/tmp/said.json', str(P.get('own_files', 20)))
    said, classes = json.load(open('/tmp/said.json')), json.load(open('/tmp/new/classes.json'))

    began, index = time.monotonic(), ask('/state')['xsection']
    days = sorted(n for n in index if n.startswith('broker-'))
    _, price = next(files(['price']))
    candles = {}
    for t, d, c in zip(price['t'], price['d'], price['c']):
        if c is not None:
            candles.setdefault(t, []).append(d)
    of, recent = {}, {}
    for name, doc in files(days):
        d, at = doc['date'], 0
        kind = [1 if classes.get(b) == 'Institutional-heavy' else 2 if classes.get(b) == 'Retail-heavy' else 0 for b in doc['brokers']]
        keep = said['from'] <= d <= said['to']
        for x in doc['tickers']:
            inst = ret = allb = 0
            own = recent.setdefault(x['t'], []) if keep else None
            for k in range(at, at + x['rows']):
                if doc['m'][k]:
                    continue
                bv, sv, b = doc['bv'][k], doc['sv'][k], doc['b'][k]
                allb += bv
                if kind[b] == 1:
                    inst += bv - sv
                elif kind[b] == 2:
                    ret += bv - sv
                if keep:
                    own.append((d, doc['brokers'][b], doc['i'][k], bv, sv, doc['bl'][k], doc['sl'][k]))
            at += x['rows']
            of.setdefault(x['t'], {})[d] = (inst, ret, allb)
    out(read=len(days), s=round(time.monotonic() - began))

    for window, its in said['states'].items():
        count, wrong, none, lasting = {}, [], 0, 0
        for t, (words, n) in its.items():
            ds = sorted(candles.get(t, []))
            while ds and ds[-1] not in of.get(t, {}):  # the broker data ends some days before the prices: read on its own newest day
                ds.pop()
            want = stands(ds, of.get(t, {}), int(window)) if ds else (None, None)
            got = (words[0] if len(words) == 1 else None if not words else 'several', n)
            if want[0] is None:
                none += 1
            else:
                count[want[0]] = count.get(want[0], 0) + 1
                lasting += (want[1] or 0) > 21
            if got != want:
                wrong.append([t, got, want])
        out(window=window, stocks=len(its), different=len(wrong), first=wrong[:8], count=count, no_state=none, longer_than_21_days=lasting)

    wrong, rows_read, left = [], 0, 0
    for t, x in said['told'].items():
        want = answers(recent.get(t, []), said['last'].get(t))
        if x is None:
            if want:
                wrong.append([t, 'nothing told'])
            continue
        got = x['flow']['rows']
        rows_read += len(want)
        left += max(0, len(want) - 3)
        if [r[0] for r in got] != [r[0] for r in want] or not all(same(a, b) for r, w in zip(got, want) for a, b in zip(r[1:], w[1:])):
            wrong.append([t, [r[0] for r in got], [r[0] for r in want]])
        for lead, order in (('buyers', (1, 2, 4)), ('paid', (2, 3, 1)), ('holding', (4, 3, 1))):
            if x[lead]['rows'] != [[r[0], *(r[k] for k in order)] for r in got]:
                wrong.append([t, lead])
    out(answers=len(said['told']), rows=rows_read, different=len(wrong), first=wrong[:8], since=said['from'], to=said['to'], sessions=said['sessions'], with_one_that_left=left)
    for t in P.get('read', []):
        x = said['told'].get(t)
        if x:
            out(read=t, state=said['states']['20'][t], says={k: v['says'] for k, v in x.items()})
    print('JOB_DONE', flush=True)


if __name__ == '__main__':
    main()
