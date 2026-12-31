"""Writes what the engine says after three made-up days, for the page's look check and edge-bff's tests: the real engine on a made-up market, so its shape is the engine's
(test_engine.py test_the_sample_is_what_the_engine_says). Every price and word is made up.
     AI_TRADER_TEST_POSTGRES_URL=... python tests/sample.py ../edge-bff/strategy_monitor/tests/look/ai_state.json"""
import json
import random
import sys

SAID = ['Harga {c} naik cepat karena banyak short dipaksa tutup, tetapi pembeli spot sudah berkurang. Saya masuk {d} dengan stop di atas puncak tadi. Yang melawan: tren 4 jam masih naik.',
        '{c} ditahan pembeli besar di spot, sementara posisi terbuka turun. Penjual tampak kehabisan tenaga. Saya salah kalau harga tutup di bawah stop.',
        'Funding {c} negatif dan open interest naik: banyak yang membuka short di harga rendah. Saya masuk {d}. Lawannya: BTC masih turun.']
WAIT = ['Belum ada yang cukup kuat. BTC bergerak mendatar dan volume tipis. Saya tunggu harga keluar dari rentang 24 jam.', 'Rasio long/short {c} sudah ekstrem, tetapi harga belum bereaksi. Saya tunggu penjual spot masuk dulu.']


def write(path, database):
    from test_engine import A, B, M, KEY, Stand
    from starlette.testclient import TestClient
    st, rnd = Stand(database, 'claude-1'), random.Random(11)
    m = st.m
    for i, (t, p) in enumerate({'CRYPTO:BTC': 48500., 'CRYPTO:HYPE': 69.8, 'CRYPTO:PUMP': .003243, 'CRYPTO:ETH': 1712., 'CRYPTO:XMR': 402.7, 'CRYPTO:PEPE': .00000379}.items()):
        m.bars[t] = [(m.now - 300 * k, p, p, p, p) for k in range(3, 0, -1)]
    coins = [t for t in m.bars if t not in (A,)]

    def candle():
        """every coin moves; closed at the next five minutes"""
        m.now = m.now // 300 * 300
        for t, b in m.bars.items():
            p = b[-1][4]
            c = p * (1 + rnd.gauss(0, .0022 if t == A else .0045))
            b.append((m.now, p, max(p, c) * (1 + abs(rnd.gauss(0, .001))), min(p, c) * (1 - abs(rnd.gauss(0, .001))), c))
        m.now += 305
    st.look()
    # two alarms: one on every coin, whose numbers are drawn, and one on the price
    numbers, plain = random.Random(5), m.judged

    def judged(a, t):
        got = plain(a, t)
        if a['match'] == 'all':
            for x in got['closes']:
                now = [round(numbers.uniform(0, 100), 1), round(numbers.gauss(0, 1.2), 1), 48344.68]
                x.update(now=now, each=[now[0] > 90, now[1] < -1, True], was=False)
                x['met'] = all(x['each'])
        return got
    m.judged = judged
    for name, coins, match, quiet, conditions, why, past in (
            ('Short menyerah', None, 'all', 240, [('dv_liquidations', 'short', 'percentile', 'above', 90.0), ('dv_cvd_futures', 'delta', 'sd', 'below', -1.0), ('price', None, 'value', 'above', 47000.0, {'ticker': 'CRYPTO:BTC', 'timeframe': '4h'})], 'Pembeli paksa mungkin sudah habis. Saya mau melihat apakah pembeli spot masih masuk.', (93, 130, 1.4)),
            ('PUMP keluar rentang', ['CRYPTO:PUMP'], 'any', 120, [('price', None, 'value', 'below', .00305), ('price', None, 'value', 'above', .0034)], 'Di luar rentang ini dugaan saya salah.', (93, 28, .3))):
        st.sql('INSERT INTO ai_trader.alarm (trader, created_at, name, version, status, tickers, timeframe, match, conditions, quiet_minutes, reason, past) VALUES (%s, to_timestamp(%s), %s, 1, %s, %s::text[]::ai_trader.ticker[], %s, %s, %s, %s, %s, %s)', 'claude-1', m.now,
               name, 'active', coins, '1h', match, json.dumps([{**dict(zip(('indicator', 'output', 'compare', 'op', 'level'), c)), **(c[5] if len(c) > 5 else {})} for c in conditions]), quiet, why, json.dumps(dict(zip(('days', 'calls', 'per_day'), past))))
    for n in range(3 * 288):
        candle()
        if not st.look():
            continue
        t = rnd.choice(coins)
        held = {r['ticker'] for r in st.rows("SELECT ticker FROM ai_trader.trade WHERE trader = %s AND status IN ('entering', 'open')", st.trader)}
        p, c, d = m.bars[t][-1][4], t.split(':')[1], rnd.choice([1, -1])
        if held and rnd.random() < .25:
            st.decide('close', ticker=rnd.choice(sorted(held)), check=120)
            st.sql('UPDATE ai_trader.decision SET reasons = %s WHERE decision_id = (SELECT max(decision_id) FROM ai_trader.decision)', 'Alasan masuknya sudah tidak ada: pembeli spot berhenti dan posisi terbuka turun lagi.')
        elif t not in held and rnd.random() < .7:
            st.decide('open', ticker=t, side='long' if d > 0 else 'short', stop=p * (1 - .012 * d), target=p * (1 + .024 * d), check=180)
            st.sql('UPDATE ai_trader.decision SET reasons = %s WHERE decision_id = (SELECT max(decision_id) FROM ai_trader.decision)', rnd.choice(SAID).format(c=c, d='long' if d > 0 else 'short'))
        else:
            st.hand(check=150, saw=rnd.choice(WAIT).format(c=c), watch=[{'ticker': t, 'timeframe': '1h', 'indicator': 'price', 'output': None, 'v': p, 'pct': None}])
        st.look()
    st.sql("INSERT INTO ai_trader.experiment (trader, hypothesis, rules, tickers, timeframe, indicators) VALUES (%s, 'Short yang dipaksa tutup membuat harga naik terlalu jauh, lalu turun lagi.', 'Short di open berikutnya sesudah dua candle likuidasi; keluar sesudah 12 candle.', '{CRYPTO:PUMP,CRYPTO:HYPE}', '1h', '{dv_liquidations}')", st.trader)
    st.sql("INSERT INTO ai_trader.experiment_result SELECT experiment_id, trader, now(), 'rejected', 41, 43.9, -0.12, 'Tidak lebih baik daripada masuk di jam acak. Biaya memakan hasilnya.' FROM ai_trader.experiment WHERE trader = %s", st.trader)
    # the strategy uses the second rule of that test: what it shows is that one's
    st.sql("INSERT INTO ai_trader.experiment_coin (experiment_id, trader, rule, ticker, verdict, trades, win_rate_pct, average_net_pct) SELECT experiment_id, trader, r, t, 'unclear', n, 50, v FROM ai_trader.experiment, (VALUES ('A', 'CRYPTO:PUMP', 41, -0.12), ('B', 'CRYPTO:PUMP', 22, 0.9), ('B', 'CRYPTO:HYPE', 11, 0.3)) x(r, t, n, v) WHERE trader = %s", st.trader)
    st.sql("UPDATE ai_trader.strategy SET experiments = ARRAY(SELECT experiment_id FROM ai_trader.experiment WHERE trader = %s), experiment_rules = '{B}' WHERE trader = %s", st.trader, st.trader)
    # the strategy went on: the trades went in by its first version. One beside it that is a draft, and one that was given up
    rule = lambda side, coins: json.dumps({'side': side, 'coins': coins, 'timeframe': '1h'})      # noqa: E731
    st.sql("INSERT INTO ai_trader.strategy (trader, created_at, name, version, status, rules, reason, experiments, experiment_rules, entry, launched, launched_on) SELECT trader, to_timestamp(%s), name, 2, status, 'Sama dengan versi 1, tetapi hanya PUMP dan HYPE, dan hanya bila likuidasi short sudah reda.', 'Di koin lain pembeli paksanya terlalu sedikit.', experiments, experiment_rules, %s, true, '{CRYPTO:PUMP}' FROM ai_trader.strategy WHERE trader = %s", m.now - 7200, rule('short', ['CRYPTO:PUMP', 'CRYPTO:HYPE']), st.trader)
    for name, status, side, coins, rules in (('dasar_btc_ditahan', 'active', 'long', [A], 'Long BTC saat penjual besar di futures ditampung di dasar 24 jam, lalu harga menutup di atas EMA 20.'), ('funding_xmr', 'retired', 'long', ['CRYPTO:XMR'], 'Long XMR saat funding negatif. Dihentikan: terlalu jarang.')):
        st.sql("INSERT INTO ai_trader.strategy (trader, created_at, name, version, status, rules, reason, entry) VALUES (%s, to_timestamp(%s), %s, 1, %s, %s, 'Masih dicatat dulu, belum diluncurkan.', %s)", st.trader, m.now - 3600, name, status, rules, rule(side, coins))
    st.sql("INSERT INTO ai_trader.owner_call (trader, due_at, days, message) VALUES ('claude-1', to_timestamp(%s), '{1,2,3,4,5,6,7}', 'Ringkas pasar semalam, lalu cek posisi'), ('claude-1', to_timestamp(%s), NULL, 'Nilai ulang PUMP')", m.now // 86400 * 86400 + 86400, m.now + 100_000)
    # its theme now, and one before that ended in the middle of its trades
    st.sql('DELETE FROM ai_trader.theme WHERE trader = %s', st.trader)
    for name, words, at in (('Free', 'Bebas: Anda memilih sendiri apa yang dicari.', m.now - 3 * 86400), ('Crowded side', 'Cari kerumunan yang sudah terlalu ramai di satu sisi: Long/Short Z-Score, Accounts Short, dan funding. Yang dicari adalah saat dorongannya habis.', m.now - 86400)):
        st.sql('INSERT INTO ai_trader.theme (trader, created_at, name, words) VALUES (%s, to_timestamp(%s), %s, %s)', st.trader, at, name, words)
    st.start()
    st.look()
    with TestClient(M.create_app(st.s, engine=st.e, loop=False)) as c:
        got = c.get('/v1/state', headers={M.KEY_HEADER: KEY}).json()
    with open(path, 'w') as f:
        json.dump(got, f, ensure_ascii=False, indent=1)
    return got


if __name__ == '__main__':
    import conftest
    made = conftest.database.__wrapped__() if hasattr(conftest.database, '__wrapped__') else conftest.database._get_wrapped_function()()
    try:
        x = write(sys.argv[1], next(made))
        t = x['traders'][0]
        print(len(t['closed']), 'closed', len(t['open']), 'open', len(t['decisions']), 'decisions', len(t['points']), 'points', round(t['value'], 2))
    finally:
        next(made, None)
