"""The AI Screener on the beta, read from inside (EXEC-SCREENER-SIMPLE UD929), run on orc-test-runner:

  RUN_JOB_EXTRA_VARS='TABLE_KEY=${{screener-table-beta.SCREENER_TABLE_KEY}}' scripts/onboarding/run_job.sh verification/screener/ask_trial/live_check.py <{}.json> <log>

1. Chart patterns: for every type, stage and timeframe the stocks the service finds are those of Pattern Scan's newest stored Strict scan (edge_bff.pattern_scan_results), its breakout and target the same.
2. Real questions of the model the page starts with, and of the other: what each was read as, the stocks counted, the time and the cost. A group's average and a ranking are worked out again from the
   service's plain screen. Reads only; the questions cost about US$ 0.01. It prints counts, no stock."""
import gzip, json, os, time, urllib.error, urllib.request
import psycopg

PARAMS = json.load(open('params.json'))
BASE, KEY = f"http://{PARAMS.get('host', 'screener-table-beta')}.railway.internal:8080", os.environ['TABLE_KEY'].strip()
bad = []


def call(path, body=None, method=None, owner='c' * 16):
    r = urllib.request.Request(BASE + path, method=method or ('POST' if body is not None else 'GET'), data=None if body is None else json.dumps(body).encode(),
                               headers={'x-screener-table-key': KEY, 'x-screener-owner': owner, 'content-type': 'application/json', 'accept-encoding': 'gzip'})
    try:
        with urllib.request.urlopen(r, timeout=90) as a:
            raw = a.read()
            return a.status, json.loads(gzip.decompress(raw) if a.headers.get('content-encoding') == 'gzip' else raw)
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b'{}')


def say(ok, what, more=''):
    print(('OUT ok   ' if ok else 'ERR      ') + what + ' ' + str(more)[:700], flush=True)
    if not ok:
        bad.append(what)


# ---- 1. the patterns
held, meta = call('/v1/patterns')[1]['patterns'], call('/v1/meta')[1]
cat = call('/v1/catalog')[1]
types = {i['id'][3:]: i['id'] for i in cat['indicators'] if i['id'].startswith('cp_') and not i['id'].startswith('cp_any_')}
PATTERNS = PARAMS.get('patterns', True)    # {"patterns": false}: the 640 questions of the first part left out; {"ask": [words]}: only the questions that hold one of them; {"questions": {question: kind}}: these in their place;
                                           # {"counts": [[indicator, filter, settings, broker, stocks]]}: how many stocks a table of the author's machine finds above 0, made from the same published files
with psycopg.connect(os.environ['DATABASE_URL']) as c:
    c.execute('SET default_transaction_read_only = on')
    everyone = call('/v1/screen', {'logic': 'all', 'conds': [], 'uni': {}})[1]['rows']
    market = {r['t'] for r in everyone}
    for tf, name in (('1D', 'daily'), ('4h', '4h'), ('1h', '1h'), ('15m', '15m')) if PATTERNS else ():
        rid, version, gz, finished = c.execute("""SELECT result_id, data_version, result, finished_at FROM edge_bff.pattern_scan_results WHERE timeframe=%s AND profile='strict' AND state='done'
            ORDER BY published_at DESC, result_id DESC LIMIT 1""", (tf,)).fetchone()
        rows = [r for r in json.loads(gzip.decompress(bytes(gz)))['patterns'] if r['ticker'] in market]
        say(held.get(name) == f'{version}:{rid}', f'{tf}: the newest scan is held', f'finished {finished:%Y-%m-%d %H:%M} UTC, {len(rows)} patterns of listed stocks')
        asked = wrong = found = prices = 0
        for stage in ('forming', 'awaiting', 'confirmed', 'reached', 'active'):
            for k, i in types.items():
                want = {r['ticker'] for r in rows if r['type'] == k and (r['stage'] in ('forming', 'awaiting', 'confirmed') if stage == 'active' else r['stage'] == stage)}
                _, a = call('/v1/screen', {'logic': 'all', 'conds': [{'id': 'a', 'i': i, 'f': 's1', 'op': 'in', 'n': 1, 'p': {}, 'pick': stage, 'tf': name}], 'uni': {}}, owner=f'{asked // 200:016x}')
                got = {r['t']: r['cells']['a'].get('pat', []) for r in a.get('rows', [])}
                asked += 1
                wrong += set(got) != want
                found += len(want)
                for t, pats in got.items():
                    mine = sorted((r['breakout'], r['target'] if r['target'] is not None else -1) for r in rows if r['ticker'] == t and r['type'] == k and (r['stage'] == stage or stage == 'active' and r['stage'] in ('forming', 'awaiting', 'confirmed')))
                    prices += sorted((p['b'], p['g'] if p['g'] is not None else -1) for p in pats) != mine
        say(not wrong and not prices, f'{tf}: every type and stage finds Pattern Scan\'s stocks', f'{asked} questions, {found} stocks in all, {wrong} different, {prices} with other prices')

# ---- 2. the days of the figures, against the prices in PostgreSQL (UD934)
def days(stock, conds, more={}):
    return call('/v1/ask/days', {'stock': stock, 'ask': {'logic': 'all', 'conds': conds, 'uni': {}, **more}})


roc = next(i for i in cat['indicators'] if i['id'] == 'I17')
one = {q['k']: next(n for n, o in enumerate(q['o']) if o['t'] == '1') for q in roc['p']}
with psycopg.connect(os.environ['DATABASE_URL']) as c:
    c.execute('SET default_transaction_read_only = on')
    for t in ('PWON', 'WIIM', 'BBCA', 'ASII', 'TOOL'):
        s, a = days(t, [{'id': 'a', 'i': 'I17', 'f': 'n1', 'op': 'gt', 'v': -1e6, 'p': one}])
        if s != 200:
            say(False, f'{t}: its days', (s, a))
            continue
        mine = {d['day']: d for d in a['found']['days']}
        px = c.execute("""SELECT date::text, close FROM public."Price_Stock_Indonesia_IDX" WHERE ticker = %s AND date <= %s ORDER BY date DESC LIMIT 22""", (t, meta['price'])).fetchall()
        off = [d for (d, x), (_, y) in zip(px, px[1:]) if d not in mine or abs(mine[d]['v']['a'] - (float(x) / float(y) - 1) * 100) > .01 or abs(mine[d]['since'] - (float(px[0][1]) / float(x) - 1) * 100) > .02]
        say(not off and len(mine) == 21, f'{t}: 21 days, each with its date, its change and the change since', f'{min(mine)} to {max(mine)}, {len(off)} different')

# ---- 3. the figures of the other pages (UD943): as many stocks above 0 as on the author's machine, from the same published files
if PARAMS.get('counts'):
    off, skip = [], set(PARAMS.get('without', []))    # stocks that came after that table was made
    for n, (i, f, p, br, want) in enumerate(PARAMS['counts']):
        s, a = call('/v1/screen', {'logic': 'all', 'conds': [{'id': 'a', 'i': i, 'f': f, 'op': 'gt', 'v': 0, 'p': p, **({'br': br} if br else {})}], 'uni': {}}, owner=f'{n // 100:015x}d')
        if s != 200 or (got := len([r for r in a['rows'] if r['t'] not in skip])) != want:
            off.append((i, f, p, br, want, got if s == 200 else (s, a)))
    print('OUT stocks', len(everyone), 'left out', sorted(skip & market), flush=True)
    say(not off, 'the figures of Broker P&L, Sector Analysis and the Leaderboard', f"{len(PARAMS['counts'])} asked, {len(off)} with another number of stocks {off[:4]}")

# ---- 4. real questions
start = call('/v1/ask')[1]
say(start['on'] and len(start['models']) == 2 and start['models'][0]['level'] == 'high', 'the page starts', {'models': [(m['name'], m['level'], m['price']) for m in start['models']], 'dates': start['dates']})
QUESTIONS = ['Bullish flag di 4 jam dan RSI harian di bawah 60', 'saham bank yang RSI-nya di bawah rata-rata saham bank', '10 saham dengan net buy asing terbesar minggu ini', 'double bottom harian yang sudah breakout', 'asing jualan 4 hari berturut-turut tapi harganya naik hari ini',
             'saham yang polanya bagus', 'PER di bawah 10', 'saham likuid yang trade flow-nya seperti ASII', 'saham yang frekuensi spike-nya seperti BBCA 2 hari lalu', 'kapan PWON mengalami frequency spike seperti BBCA hari ini', 'WIIM muncul di filter mana saja yang menarik?', 'WIM muncul di filter mana saja?', 'saham yang ada di radar saja']
usd = 0
for m in start['models']:
    for at, q in enumerate([q for q in (list(PARAMS.get('questions') or QUESTIONS) if m is start['models'][0] else [] if PARAMS.get('questions') else QUESTIONS[:3]) if not PARAMS.get('ask') or any(w in q for w in PARAMS['ask'])]):
        s, a = call('/v1/ask', {'q': q, 'turns': [], 'model': m['id'], 'level': m['level']}, owner=('a' if m is start['models'][0] else 'b') * 15 + str(at // 8))    # ten questions a minute of one owner
        if s != 200:
            say(False, q, (s, a))
            continue
        usd += a['by']['usd']
        read = [f"{x['n']}: {x['text']}" for x in a.get('items', [])] or a.get('question') or a.get('missing') or (f"{len(a['found']['days'])} days, {a['found'].get('ref')}" if a['kind'] == 'days' else {k: len(v) for k, v in a['about'].items() if isinstance(v, list)} if a['kind'] == 'stock' else None) or ([a['words']['like']['text']] if a['words'].get('like') else []) + [w['text'] for w in a['words']['stocks'] + a['words']['conds']] + ([a['words']['rank']['text']] if a['words']['rank'] else [])
        say(a['kind'] == (PARAMS['questions'][q] if PARAMS.get('questions') else 'ask' if 'bagus' in q else 'cannot' if 'PER' in q else 'days' if 'kapan' in q else 'stock' if 'WIIM' in q or 'WIM ' in q else 'screen'), f"{m['name']}: {q}", f"{a['kind']} {read} -> {a['answer']['match'] if a['kind'] == 'screen' else '-'} stocks, {a['by']['ms']} ms, $ {a['by']['usd']:.5f}")
        if a['kind'] == 'screen' and a['answer'].get('avg'):
            _, all_ = call('/v1/screen', {'logic': 'all', 'conds': [{**a['ask']['conds'][0], 'avg': None, 'op': 'gt', 'v': -1e9}], 'uni': {**a['ask']['uni']}})
            v = [r['cells'][a['ask']['conds'][0]['id']]['v'] for r in all_['rows']]
            v = [x for x in v if x is not None]
            mean = sum(v) / len(v)
            say(abs(mean - list(a['answer']['avg'].values())[0]['v']) < 0.01 and sum(x < mean for x in v) == a['answer']['match'], 'the average by hand', f'{mean:.2f} of {len(v)} stocks, {sum(x < mean for x in v)} below')
        if a['kind'] == 'screen' and a['ask'].get('rank'):
            r = a['ask']['rank']
            _, all_ = call('/v1/screen', {'logic': 'all', 'conds': [{**r['c'], 'op': 'gt', 'v': -1e9}], 'uni': a['ask']['uni']})
            top = [x['t'] for x in sorted((x for x in all_['rows'] if x['cells']['rank']['v'] is not None), key=lambda x: (-x['cells']['rank']['v'], x['t']))][:r['n']]
            _, as_cond = call('/v1/screen', {'logic': 'all', 'conds': [{**r['c'], 'op': 'gt', 'v': a['answer']['rank']['bound']}], 'uni': a['ask']['uni']})
            say(top == [x['t'] for x in a['answer']['rows']] and sorted(top) == sorted(x['t'] for x in as_cond['rows']), 'the ranking by hand, and as a condition of the Screener', len(top))
# ---- 5. {"after": [[question, the next one, its kind, what must stand in what is said]]}: a question that goes on from a screen; a screen with a group, or with stocks left out, is counted again by hand
for at, (first, q, kind, words) in enumerate(PARAMS.get('after', [])):
    m, who = start['models'][0], 'd' * 15 + str(at)
    _, a = call('/v1/ask', {'q': first, 'turns': [], 'model': m['id'], 'level': m['level']}, owner=who)
    s, b = call('/v1/ask', {'q': q, 'turns': [{'q': first, 'ask': a['ask']}], 'model': m['id'], 'level': m['level']}, owner=who)
    used = b.get('used') or {}
    told = f"{b.get('note', '')} not used: {used.get('not')} used: {[w['text'] for w in used.get('words', {}).get('conds', [])]} {[x['text'] for x in used.get('how', [])]}"
    say(s == 200 and b['kind'] == kind and words.lower() in told.lower(), f'{first} / {q}', f"{b.get('kind')} {told}")
for q in PARAMS.get('joined', []):
    m = start['models'][0]
    _, a = call('/v1/ask', {'q': q, 'turns': [], 'model': m['id'], 'level': m['level']}, owner='e' * 16)
    ask, cs = a.get('ask') or {}, (a.get('ask') or {}).get('conds', [])
    alone = {c['id']: {r['t'] for r in call('/v1/screen', {'logic': 'all', 'conds': [{**c, 'g': None}], 'uni': {**ask['uni'], 'not': None}})[1]['rows'] if r['met'] == 1} for c in cs}
    everyone = {r['t']: r for r in call('/v1/screen', {'logic': 'all', 'conds': [], 'uni': {**ask['uni'], 'not': None}})[1]['rows']} if cs else {}
    parts = [set.union(*[alone[c['id']] for c in cs if c.get('g') == g]) for g in {c['g'] for c in cs if c.get('g')}] + [alone[c['id']] for c in cs if not c.get('g')]
    left, no = set.intersection(*parts) if parts and ask.get('logic') == 'all' else set(), ask.get('uni', {}).get('not') or {}
    left -= {t for t, r in everyone.items() if r['sector'] in no.get('sec', []) or r['industry'] in no.get('ind', []) or t in no.get('only', [])}
    say(bool(cs) and {r['t'] for r in a['answer']['rows']} == left, 'counted by hand: ' + q, f"{[w['text'] for w in a['words']['stocks'] + a['words']['conds']]} {a['words'].get('groups') and 'joined'} -> {a['answer']['match']} stocks, by hand {len(left)}")
print(f'OUT cost $ {usd:.4f}')
print('VERDICT ' + ('PASS' if not bad else 'FAIL ' + '; '.join(bad)))
print('JOB_DONE')
