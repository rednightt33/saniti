"""What the Setups table's strategies cost the asset-indicator-worker (UD1120), on the real market: a copy of the worker of this commit runs here and, once its counts of the day are done (POST /v1/setups waits behind them in the first
minutes: `Room.recount`), it is left alone for five minutes, then asked every 5 seconds as edge-bff asks it, for ten. Processor seconds of the process, how long an answer takes, its memory, the size of what a page reads.

Then the past: every signal of the last 26 days on the 15 rows beside the trades POST /v1/replay counts of the same rule, without "one trade at a time" on either side (with it the replay leaves out a signal while a trade is open; edge-bff does the
same for the paper trades, not this engine). Reads only."""
import datetime as dt, gzip
import json, os, re, subprocess, threading, time, urllib.error, urllib.request
from pathlib import Path
KEY, MINE = os.environ['INDICATOR_WORKER_KEY'], 'http://127.0.0.1:8099'
say = lambda *a: print(*a, flush=True)      # noqa: E731
RULES = json.loads(Path('/job/setups_rules.json').read_text())
ON = {'ai_366': 'ETH BTC', 'ai_163': 'ETH BTC RAY', 'ai_354': 'ETH PEPE GRAM', 'ai_288': 'RAY ETH PEPE HYPE', 'ai_336': 'CVX ETH RAY'}
rules = [{**r, 'coins': ['CRYPTO:' + c for c in ON[r['id']].split()]} for r in RULES]


size, at = {}, lambda t: dt.datetime.fromtimestamp(t, dt.timezone.utc).strftime('%m-%d %H:%M')      # noqa: E731


def ask(path, body=None):
    r = urllib.request.Request(MINE + path, None if body is None else json.dumps(body).encode(), {'x-indicator-worker-key': KEY, 'content-type': 'application/json'})
    b = urllib.request.urlopen(r, timeout=280).read(); size[path] = (len(b), len(gzip.compress(b)))
    return json.loads(b)


def used(pid):
    f = Path(f'/proc/{pid}/stat').read_text().rsplit(')', 1)[1].split()
    return (int(f[11]) + int(f[12])) / os.sysconf('SC_CLK_TCK')


def memory(pid):
    return round(int(re.search(r'VmRSS:\s+(\d+)', Path(f'/proc/{pid}/status').read_text()).group(1)) / 1024)


w = subprocess.Popen(['node', '--max-old-space-size=256', '--single-threaded-gc', '--experimental-strip-types', '--no-warnings=ExperimentalWarning', '--import', '../backtest-worker/loader/register.mjs', 'src/server.ts'], cwd='/job/apps/asset-indicator-worker',
                     env={**{k: v for k, v in os.environ.items() if k != 'DATABASE_URL'}, 'PORT': '8099', 'MALLOC_ARENA_MAX': '2'}, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
threading.Thread(target=lambda: [None for _ in w.stdout], daemon=True).start()
try:
    began, left = time.time(), ['5m', '15m', '1h', '4h', '1D']
    while left and time.time() - began < 900:
        time.sleep(10)
        try:
            left = [tf for tf in left if ask(f'/v1/unusual?tf={tf}')['days'] is None]
        except (OSError, urllib.error.HTTPError):
            pass
    say('COUNTED after', round(time.time() - began), 's, left', left, '; processor', round(used(w.pid)), 's')
    for name, minutes, asked in (('alone', 5, False), ('asked', 10, True)):
        a, t0, took, rss = used(w.pid), time.time(), [], []
        while time.time() - t0 < minutes * 60:
            z = time.time()
            if asked:
                x = ask('/v1/setups', {'rules': rules, 'trades': [], 'since': int(z) - 3 * 86400}); took.append(1000 * (time.time() - z)); assert len(x['rows']) == 15, x['errors']
            rss.append(memory(w.pid)); time.sleep(max(0, 5 - (time.time() - z)))
        s = sorted(took); say('MEASURED', name, 'processor', round((used(w.pid) - a) / (time.time() - t0), 4), 'of one; RSS mean', round(sum(rss) / len(rss)), 'most', max(rss), 'MB', *(['; an answer: median', round(s[len(s) // 2]), 'ms, 95%', round(s[int(len(s) * .95)]), 'ms, most', round(s[-1]), 'ms, slow ones', [round(v) for v in s if v > 500][-12:]] if s else []))
    ask('/v1/setups/bars', {'ticker': 'CRYPTO:ETH', 'to': None}); ask('/v1/setups/chart', {'ticker': 'CRYPTO:ETH', 'rule': rules[1], 'to': None, 'trade': False}); say('SIZES bytes, gzip', json.dumps(size))
    now = int(time.time()); got = ask('/v1/setups', {'rules': rules, 'trades': [], 'since': now - 26 * 86400})
    for q in rules:
        for coin in q['coins']:
            e = {k: v for k, v in q['entry'].items() if k not in ('risks', 'risk_pct', 'coins', 'one_at_a_time')}
            x = ask('/v1/replay', {'ticker': coin, 'timeframe': e['timeframe'], 'cost_pct': .1, 'least_reward': 0, 'rules': [{'id': 'x', 'entry': e, 'hours': q['hours']}]})['rules'][0]
            # a trade that has not ended yet is not among those of the replay, whose candles end with the last published day
            z = x['until'] - (q['hours'] + 1) * 3600; then = {t for t, _ in x['trades'] if now - 26 * 86400 < t < z}; new = {s['t'] + 300 for s in got['signals'] if s['setup'] == q['id'] and s['ticker'] == coin}
            say('PAST', q['id'], coin[7:], 'both', len(then & new), 'only replay', [at(t) for t in sorted(then - new)], 'only new', [at(t) for t in sorted(new - then) if t < z], '; later, not to be compared yet', len([t for t in new if t >= z]))
finally:
    w.terminate()
say('JOB_DONE')
