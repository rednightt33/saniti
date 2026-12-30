"""Where edge-bff's memory goes in a scheduled pattern scan (the user 2026-12-30: "nyala terus dan gede memorynya sampai 800MB"). The page's own code
(app/pattern_scan.py: read, finished, KeptCandles) on answers of the real size, made up: four timeframes at once, Strict then Loose, a slot after the other.
No network, no database. Usage (from apps/edge-bff): [MALLOC_ARENA_MAX=2 ...] python ../../verification/edge_memory/scan_memory.py [slots] [trim] [one | child]"""
import asyncio, ctypes, gc, gzip, json, logging, multiprocessing, os, random, sys, time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from scan_parts import parts  # noqa: E402
sys.path.insert(0, '.')
from app import pattern_scan as ps
logging.disable(logging.CRITICAL)
SLOTS, TRIM = int(sys.argv[1]) if len(sys.argv) > 1 else 4, 'trim' in sys.argv
rss = lambda: int(open('/proc/self/statm').read().split()[1]) * 4096 // 1048576
rnd = random.Random(1)


def answer(tf, profile, slot):
    """One timeframe's answer as the worker sends it: 10,340 patterns of about 1 KB and 831 stocks' candles, 18 MB inflated (ANSWER_BYTES' measure)"""
    n = {'strict': 5000, 'loose': 10340}[profile]
    pat = [{'ticker': f'T{i % 831:03d}', 'timeframe': tf, 'type': 'flag', 'direction': 'up', 'stage': 'forming', 'first_seen': '2026-12-20', 'confirmed_at': None, 'breakout': rnd.random(), 'target': rnd.random(), 'invalidation': rnd.random(),
            'points': [{'k': f'2026-12-{j % 28 + 1:02d}', 'v': rnd.random() * 1000, 'n': j} for j in range(12)]} for i in range(n)]
    candles = {tf: {f'T{i:03d}': {'k': list(range(120)), **{c: [round(rnd.random() * 9000, 2) for _ in range(120)] for c in 'ohlcv'}} for i in range(831)}}
    return gzip.compress(json.dumps({'state': 'done', 'key': 'a' * 32, 'result': {'timeframes': {tf: {'data_version': f'{slot:032x}', 'as_of': '2026-12-29'}}, 'profile': profile, 'engine': 'e', 'patterns': pat, 'candles': candles}}).encode(), 5)


class Table:
    def newest(self, tf, profile, offset=0): return None
    def save(self, result, gz, source, previous, new, truncated, candles=()): return random.getrandbits(30), 1
    def candles_newer(self, held): return []


class Scans(ps.PatternScan):
    def __init__(self):
        self.results = Table(); self.candles = ps.KeptCandles(self.results); self.settings = type('S', (), {'site': 'x'})()


async def main():
    files = {}
    for p in ps.PROFILES:
        for tf in ps.TIMEFRAMES:
            files[p, tf] = answer(tf, p, 1)
    gc.collect(); ctypes.CDLL('libc.so.6').malloc_trim(0)
    s, start = Scans(), rss()
    line, took = [], []
    class A:
        raw = None
        def __init__(self, gz): self.gz = gz
    turn = asyncio.Lock()
    async def one(p, tf):
        if 'child' in sys.argv:         # each answer in a process of its own, one after the other
            async with turn:
                with ProcessPoolExecutor(1, mp_context=multiprocessing.get_context('spawn')) as pool: gz, packs, meta, n = await asyncio.get_running_loop().run_in_executor(pool, parts, files[p, tf], tf)
            s.candles.put(tf, p, 1, 'v', dict(packs)); return
        if 'one' in sys.argv:           # as now, but one answer at a time
            async with turn: return await s.finished(await s.read(A(files[p, tf])), 'hourly')
        await s.finished(await s.read(A(files[p, tf])), 'hourly')
    for _ in range(SLOTS):
        t = time.time(); most = 0
        for p in ps.PROFILES:
            job = asyncio.gather(*(one(p, tf) for tf in ps.TIMEFRAMES))
            while not job.done(): await asyncio.sleep(.05); most = max(most, rss())
            await job
        if TRIM: gc.collect(); ctypes.CDLL('libc.so.6').malloc_trim(0)
        line.append(f'+{rss() - start} (most +{most - start})'); took.append(time.time() - t)
    kept = sum(len(b) for h in s.candles.held.values() for b in h[2].values()) / 1048576
    left = rss() - start; gc.collect(); ctypes.CDLL('libc.so.6').malloc_trim(0)
    print({k: v for k, v in os.environ.items() if k.startswith('MALLOC') or k == 'PYTHONMALLOC'} or 'as it is now', ' '.join(sys.argv[2:]), '| MB over the start after each slot:', ' '.join(line), f'| kept on purpose {kept:.0f} MB | after a trim +{rss() - start} | {sum(took) / len(took):.1f} s a slot | answer {max(len(gzip.decompress(b)) for b in files.values()) / 1e6:.0f} MB')
if __name__ == '__main__': asyncio.run(main())
