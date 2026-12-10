"""Replays an IDX-like feed: RATE updates/s over the 843 tickers (skewed: liquid stocks update more), plus an optional
burst of every ticker at once every BURST_EVERY s (like the 16:00 close). Each message: ticker, bar, OHLCV, seq, pub_ts.
Also keeps the newest state per ticker in a Redis hash (the source of truth to compare clients with)."""
import json, random, sys, time, redis
rate, seconds, burst_every = float(sys.argv[1]), float(sys.argv[2]), float(sys.argv[3])
tick = [r["d"][0] for r in json.load(open("scan.json"))["data"] if r["d"][1] == "stock"]
w = [1 / (i + 1) ** 0.8 for i in range(len(tick))]
r = redis.Redis(port=6390, db=0); r.delete("idx:truth")
seq = 0; count = 0; price = {t: 1000.0 for t in tick}; t0 = time.time(); nxt = t0; last_burst = t0
def pub(t):
    global seq, count; count += 1; seq = max(seq + 1, time.time_ns() // 1000); price[t] += random.choice((-5, 0, 5))
    m = {"t": t, "bar": int(time.time() // 900 * 900), "o": 1000, "h": max(1000, price[t]), "l": min(1000, price[t]),
         "c": price[t], "v": seq, "seq": seq, "pub_ts": time.time()}
    s = json.dumps(m); p.publish("idx:live", s); p.hset("idx:truth", t, s)
while time.time() - t0 < seconds:
    p = r.pipeline(transaction=False)
    if burst_every and time.time() - last_burst >= burst_every:
        for t in tick: pub(t)
        last_burst = time.time()
    n = max(1, int(rate / 20))
    for t in random.choices(tick, w, k=n): pub(t)
    p.execute(); nxt += n / rate; time.sleep(max(0, nxt - time.time()))
print(json.dumps({"published": count}))
