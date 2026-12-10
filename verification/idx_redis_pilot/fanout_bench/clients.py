"""N simulated browsers. mode=sse: one EventSource-like stream each; mode=poll: GET /poll every POLL_S.
Profiles: 70% one ticker (a chart), 25% a 20-ticker watchlist, 5% every ticker. Records delivery latency
(receive - pub_ts) and, at the end, compares each client's newest values with the publisher's truth (1:1 check)."""
import asyncio, json, random, sys, time, aiohttp, redis
n, mode, seconds, out, seed = int(sys.argv[1]), sys.argv[2], float(sys.argv[3]), sys.argv[4], int(sys.argv[5])
POLL_S = 1.0; URL = "http://127.0.0.1:8099"
random.seed(seed)
tick = [r["d"][0] for r in json.load(open("scan.json"))["data"] if r["d"][1] == "stock"]
w = [1 / (i + 1) ** 0.8 for i in range(len(tick))]
lat, errors, seen = [], [0], []; EVS = {}
def profile():
    x = random.random()
    if x < .70: return random.choices(tick, w, k=1)
    if x < .95: return list(set(random.choices(tick, w, k=20)))
    return None
async def sse(sess, want):
    view = {}; q = "ALL" if want is None else ",".join(want)
    try:
        async with sess.get(f"{URL}/live", params={"tickers": q}, timeout=aiohttp.ClientTimeout(total=None)) as resp:
            ev = None; t_end = time.time() + seconds
            async for raw in resp.content:
                line = raw.decode().rstrip("\n")
                if line.startswith("event: "): ev = line[7:]; EVS[ev] = EVS.get(ev, 0) + 1
                elif line.startswith("data: "):
                    now = time.time(); data = json.loads(line[6:])
                    if ev in ("snapshot", "bars"):
                        for m in data:
                            if view.get(m["t"], {"seq": -1})["seq"] < m["seq"]: view[m["t"]] = m
                            if ev == "bars": lat.append(now - m["pub_ts"])
                if time.time() > t_end: break
    except Exception as e:
        errors[0] += 1; print("ERR", type(e).__name__, e)
    seen.append((want, view))
async def poll(sess, want):
    view = {}; q = "ALL" if want is None else ",".join(want); t_end = time.time() + seconds
    await asyncio.sleep(random.random() * POLL_S)
    while time.time() < t_end:
        t0 = time.time()
        try:
            async with sess.get(f"{URL}/poll", params={"tickers": q}) as resp:
                data = await resp.json(); now = time.time()
                lat.append(now - t0)          # response time
                for m in data: view[m["t"]] = m
        except Exception: errors[0] += 1
        await asyncio.sleep(max(0, POLL_S - (time.time() - t0)))
    seen.append((want, view))
async def main():
    conn = aiohttp.TCPConnector(limit=0)
    async with aiohttp.ClientSession(connector=conn, read_bufsize=2**22) as sess:
        tasks = []
        for i in range(n):
            tasks.append(asyncio.create_task((sse if mode == "sse" else poll)(sess, profile())))
            if i % 50 == 49: await asyncio.sleep(0.05)
        await asyncio.gather(*tasks)
    truth = {k.decode(): json.loads(v) for k, v in redis.Redis(port=6390).hgetall("idx:truth").items()}
    eq = ne = 0
    for want, view in seen:
        for t in (want or truth):
            if t not in truth: continue
            if view.get(t, {}).get("c") == truth[t]["c"] and view.get(t, {}).get("seq") == truth[t]["seq"]: eq += 1
            else: ne += 1
    lat.sort(); q = lambda p: round(lat[min(len(lat) - 1, int(p * len(lat)))] * 1000, 1) if lat else None
    json.dump({"clients": n, "mode": mode, "msgs": len(lat), "p50_ms": q(.5), "p90_ms": q(.9), "p99_ms": q(.99),
               "max_ms": q(1), "errors": errors[0], "events": EVS, "values_equal_truth": eq, "values_differ": ne}, open(out, "w"))
asyncio.run(main())
