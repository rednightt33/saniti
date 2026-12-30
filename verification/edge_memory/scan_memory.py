"""What edge-bff keeps in memory after scheduled pattern scans (ERRORS M1715): the page's own code (app/pattern_scan.py read, finished, merged) on made-up answers of the real size, four timeframes at once,
Strict then Loose, slot after slot, then one opening of the page. No network, no database. From apps/edge-bff:
  [MALLOC_ARENA_MAX=2] python ../../verification/edge_memory/scan_memory.py [slots] [inside]      inside: the same work in the server's own process, as it was before the fix"""
import asyncio, ctypes, gc, gzip, hashlib, json, logging, os, random, sys, time
sys.path.insert(0, '.')
from app import aside, pattern_parts, pattern_scan as ps
logging.disable(logging.CRITICAL)
SLOTS, INSIDE = int(sys.argv[1]) if len(sys.argv) > 1 else 4, 'inside' in sys.argv
rnd = random.Random(1)
size = lambda pid: int(open(f'/proc/{pid}/statm').read().split()[1]) * 4096 / 1048576


def beside():
    out = 0
    for t in os.listdir('/proc/self/task'):
        try: out += sum(size(c) for c in open(f'/proc/self/task/{t}/children').read().split())
        except (OSError, IndexError): pass
    return out


def answer(tf, profile, slot):
    """One timeframe's answer as the worker sends it (the largest measured on 2026-12-26: 10,340 patterns and 831 stocks' candles, 18 MB inflated)"""
    n = {'strict': 5000, 'loose': 10340}[profile]
    pat = [{'ticker': f'T{i % 831:03d}', 'tf': tf, 'id': f'{tf}{i}', 'type': 'flag', 'dir': 'up', 'stage': 'forming', 't_seen': '2026-12-29', 't_confirmed': None, 'breakout': rnd.random(), 'target': rnd.random(), 'invalidation': rnd.random(),
            'points': [{'k': f'2026-12-{j % 28 + 1:02d}', 'v': rnd.random() * 1000, 'n': j} for j in range(16)]} for i in range(n)]
    candles = {tf: {f'T{i:03d}': {'k': list(range(120)), **{c: [round(rnd.random() * 9000, 2) for _ in range(120)] for c in 'ohlcv'}} for i in range(831)}}
    return gzip.compress(json.dumps({'state': 'done', 'key': 'a' * 32, 'result': {'timeframes': {tf: {'data_version': f'{slot:032x}', 'as_of': '2026-12-29'}}, 'profile': profile, 'engine': 'e', 'patterns': pat, 'candles': candles}}).encode(), 5)


class Table:
    kept = {}
    def newest(self, tf, profile, offset=0): return None
    def save(self, result, gz, *_):
        tf, = result['timeframes']; rid = len(self.kept) + 1; self.kept[result['profile'], tf] = gz; return rid, 1
    def result(self, rid): return self.kept['strict', ps.TIMEFRAMES[rid]]


class Answer:
    raw = None
    def __init__(self, gz): self.gz = gz


async def main():
    files = {(p, tf): answer(tf, p, 1) for p in ps.PROFILES for tf in ps.TIMEFRAMES}; largest = max(len(gzip.decompress(b)) for b in files.values()) / 1e6; gc.collect(); ctypes.CDLL('libc.so.6').malloc_trim(0)
    if INSIDE:
        async def run(job, meta, blobs=(), seconds=0): return await asyncio.to_thread(pattern_parts.JOBS[job], meta, blobs)
        aside.run = run
    s = ps.PatternScan(type('S', (), {'site': 'x', 'pattern_worker_url': '', 'pattern_worker_key': '', '__getattr__': lambda *_: ''})(), None); s.results = s.candles.results = Table(); start = size('self'); line, took = [], []
    if INSIDE: s.reading = asyncio.Semaphore(4)
    async def one(p, tf): await s.finished(await s.read(Answer(files[p, tf]), tf, p), 'hourly')
    async def watched(job):
        job, most, both = asyncio.ensure_future(job), 0, 0
        while not job.done(): await asyncio.sleep(.02); a, b = size('self') - start, beside(); most, both = max(most, a), max(both, a + b)
        await job; return most, both
    for _ in range(SLOTS):
        t = time.time(); m = [await watched(asyncio.gather(*(one(p, tf) for tf in ps.TIMEFRAMES))) for p in ps.PROFILES]; took.append(time.time() - t)
        line.append(f"+{size('self') - start:.0f} (most +{max(x[1] for x in m):.0f} with the process beside)")
    t = time.time(); got = []
    async def page(): got.append(await s.merged('strict', {tf: {'kind': 'stored', 'id': i} for i, tf in enumerate(ps.TIMEFRAMES)}, 'k'))
    m = await watched(page()); opened = time.time() - t
    print('inside the server' if INSIDE else 'in a process of its own', os.environ.get('MALLOC_ARENA_MAX', '-'), f'| largest answer {largest:.0f} MB | MB over the start after each slot:', ' '.join(line), f"| a slot {sum(took) / len(took):.1f} s | the page's first opening {opened:.2f} s, then +{size('self') - start:.0f} (most +{m[1]:.0f}) | {hashlib.sha256(gzip.decompress(got[0][0])).hexdigest()[:12]} {got[0][1][1:13]}")
asyncio.run(main())
