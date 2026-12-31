#!/usr/bin/env python3
"""Pemeriksaan EDGE tiap jam (user 2026-12-30): mengumpulkan angka memori, pembaruan data dan mesin Screener. BACA SAJA.

    python3 verification/service_watch/watch.py                       # sejak "Pemeriksaan terakhir" di SYSTEM_HEALTH.md
    python3 verification/service_watch/watch.py --since 2026-12-30T09:50:00+07:00
    python3 verification/service_watch/watch.py --sql "SELECT ..."    # satu pertanyaan ke database (peran pgweb, baca saja)
    python3 verification/service_watch/watch.py --log '@event:ask' --hours 2   # log semua layanan, juga deployment yang sudah diganti
    python3 verification/service_watch/watch.py --memory edge-bff-live --hours 6   # memori satu layanan per menit
    python3 verification/service_watch/watch.py --integrity           # hanya bagian B2: skala harga di harga, intraday, broker, indikator, kapitalisasi
    python3 verification/service_watch/watch.py --doc                 # apakah SYSTEM_HEALTH.md sudah diperbarui untuk pemeriksaan terakhir

Railway lewat GraphQL (scripts/railway_reference_consumers.py), database lewat pgweb (PGWEB_AUTH_USER, PGWEB_AUTH_PASS). Tidak ada rahasia
yang dicetak. Skrip hanya menyajikan angka: yang menilai wajar atau tidak adalah pemeriksanya. Pertanyaan pengguna ikut dicetak bila view-nya
sudah ada; keluaran skrip karena itu tidak disimpan di Git.
"""
import argparse, base64, collections, datetime as D, json, os, re, statistics, sys, threading, time, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / 'scripts'))
from railway_reference_consumers import DEV, PROJECT, graphql  # noqa: E402

WIB, UTC = D.timezone(D.timedelta(hours=7)), D.timezone.utc
RISE_MB = 100          # kenaikan sebesar ini atau lebih disebut lonjakan
SETTLE = 45            # menit: waktu selesai yang diberikan pada sebuah jadwal
USD_GB_MONTH = 10      # harga memori Railway, dolar per GB per bulan
VIEW = 'edge_bff.ai_screener_questions'
NOW = D.datetime.now(UTC)
HEALTH = HERE.parents[1] / 'SYSTEM_HEALTH.md'


def iso(t): return t.astimezone(UTC).isoformat()
def when(s): return D.datetime.fromisoformat(s.replace('Z', '+00:00'))
def wib(t, f='%d/%m %H:%M'): return (when(t) if isinstance(t, str) else t).astimezone(WIB).strftime(f)


# ---------- sumber ----------
def services():
    d = graphql('''query($p:String!,$e:String!){ project(id:$p){services{edges{node{id name}}}} environment(id:$e){serviceInstances{edges{node{
        serviceId cronSchedule activeDeployments{id createdAt status} domains{serviceDomains{domain}}}}}} }''', {'p': PROJECT, 'e': DEV})
    more = {x['node']['serviceId']: x['node'] for x in d['environment']['serviceInstances']['edges']}
    return {n['id']: {'name': n['name'], **more.get(n['id'], {})} for n in (x['node'] for x in d['project']['services']['edges'])}


def metric(start, step, what='MEMORY_USAGE_GB', service=None):
    d = graphql('''query($p:String!,$s:DateTime!,$e:DateTime!,$r:Int,$m:[MetricMeasurement!]!,$v:String){ metrics(projectId:$p,serviceId:$v,startDate:$s,
        endDate:$e,measurements:$m,groupBy:[SERVICE_ID],sampleRateSeconds:$r){tags{serviceId} values{ts value}} }''',
                {'p': PROJECT, 's': iso(start), 'e': iso(NOW), 'r': step, 'm': [what], 'v': service})
    return {r['tags']['serviceId']: [(v['ts'], v['value'] * 1000) for v in r['values']] for r in d['metrics']}


def billed(days):
    """{layanan: rata-rata GB yang ditagih selama `days` hari}. Railway menghitung GB-menit."""
    d = graphql('''query($p:String!,$s:DateTime!,$e:DateTime!){ usage(projectId:$p,startDate:$s,endDate:$e,measurements:[MEMORY_USAGE_GB],
        groupBy:[SERVICE_ID]){value tags{serviceId}} }''', {'p': PROJECT, 's': iso(NOW - D.timedelta(days=days)), 'e': iso(NOW)})
    out = collections.Counter()
    for r in d['usage']:
        out[r['tags']['serviceId']] += r['value'] / (1440 * days)
    return out


def deployments(start):
    d = graphql('''query($p:String!,$e:String!){ deployments(first:300,input:{projectId:$p,environmentId:$e}){edges{node{serviceId status createdAt meta}}} }''',
                {'p': PROJECT, 'e': DEV})
    return [x['node'] for x in d['deployments']['edges'] if x['node']['status'] != 'SKIPPED' and when(x['node']['createdAt']) >= start]


def logs(text, start, most=2000):
    d = graphql('''query($e:String!,$f:String,$a:String,$b:Int,$z:String){ environmentLogs(environmentId:$e,filter:$f,anchorDate:$a,beforeLimit:$b,
        beforeDate:$z){timestamp severity message tags{serviceId} attributes{key value}} }''',
                {'e': DEV, 'f': text, 'a': iso(NOW), 'b': most, 'z': iso(start)})
    out = []
    for l in d['environmentLogs']:
        a = {}
        for x in l['attributes']:
            try: a[x['key']] = json.loads(x['value'])
            except ValueError: a[x['key']] = x['value']
        out.append({'t': l['timestamp'], 'sev': l['severity'], 'msg': l['message'].strip(), 's': (l['tags'] or {}).get('serviceId'), 'a': a})
    return out


def executions(service):
    d = graphql('''query($s:String!,$e:String!){ deploymentInstanceExecutions(first:30,input:{serviceId:$s,environmentId:$e}){edges{node{createdAt
        completedAt status exitCode}}} }''', {'s': service, 'e': DEV})
    return [x['node'] for x in d['deploymentInstanceExecutions']['edges']]


_HOST, _ONE = {}, threading.Lock()
def sql(text):
    """Satu per satu, juga bila dipanggil dari banyak utas (TEMUAN.md T14 dan T19: pertanyaan bersamaan menghabiskan jatah koneksi pgweb dan memperlambat situs beta)."""
    with _ONE:
        for wait in (3, 8, 0):
            try: return _sql(text)
            except RuntimeError as e:
                if 'too many connections' not in str(e) or not wait: raise
                time.sleep(wait)


def _sql(text):
    if not _HOST:
        s = next(v for v in services().values() if v['name'] == 'pgweb')
        _HOST['h'] = s['domains']['serviceDomains'][0]['domain']
    r = urllib.request.Request(f"https://{_HOST['h']}/api/query", data=urllib.parse.urlencode({'query': text}).encode())
    r.add_header('Authorization', 'Basic ' + base64.b64encode(f"{os.environ['PGWEB_AUTH_USER']}:{os.environ['PGWEB_AUTH_PASS']}".encode()).decode())
    try:
        d = json.load(urllib.request.urlopen(r, timeout=60))
        return d['columns'], d['rows'] or []
    except urllib.error.HTTPError as e:
        raise RuntimeError(e.read().decode()[:300]) from None


def table(head, rows, wide=70):
    rows = [['' if v is None else str(v)[:wide] for v in r] for r in rows]
    w = [max(len(str(x)) for x in c) for c in zip(head, *rows)]
    for r in [head, *rows]:
        print('  ' + '  '.join(str(v).ljust(n) for v, n in zip(r, w)).rstrip())


# ---------- A. memori ----------
def rises(points, start):
    """[(mulai, dari, puncak, jam puncak, sekarang)] kenaikan >= RISE_MB sejak `start`: dari titik rendah ke puncak sesudahnya, lalu dicari lagi
    sesudah memorinya turun kembali."""
    pts, out = [p for p in points if p[0] >= start.timestamp()], []
    while pts:
        low = pts[0]; best = None
        for i, p in enumerate(pts):
            if best and p[1] < best[0][1] + (best[1][1] - best[0][1]) * .3:
                break
            if p[1] < low[1] and not best:
                low = p
            if p[1] - low[1] >= RISE_MB and (not best or p[1] > best[1][1]):
                best = (low, p, i)
        if not best:
            return out
        after = pts[best[2]:]
        out.append((best[0][0], best[0][1], best[1][1], best[1][0], after[-1][1], min(v for _, v in after)))
        pts = [p for p in after if p[0] >= (next((t for t, v in after if v < best[0][1] + (best[1][1] - best[0][1]) * .3), 9e18))]
    return out


def same_hour(week, at):
    """Pada berapa hari sebelumnya (dari yang datanya ada) memori juga naik >= RISE_MB di sekitar jam yang sama."""
    n = seen = 0
    for d in range(1, 7):
        v = [x for t, x in week if abs(t - (at - d * 86400)) <= 2700]
        if len(v) > 1:
            seen += 1; n += max(v) - min(v) >= RISE_MB
    return f'{n} dari {seen} hari' if seen else 'tak ada data'


def memory(S, start, got):
    day, week, limit, b1, b7 = (got[k] for k in ('day', 'week', 'limit', 'b1', 'b7'))
    print(f'\n## A. MEMORI (MB). Ditagih: rata-rata 24 jam {sum(b1.values()):.2f} GB, 7 hari {sum(b7.values()):.2f} GB (sekitar ${sum(b7.values()) * USD_GB_MONTH:.0f}/bulan)')
    awake = {s: v for s, v in day.items() if v and NOW.timestamp() - v[-1][0] < 600}
    print(f'Sekarang: {sum(v[-1][1] for v in awake.values()) / 1000:.2f} GB di {len(awake)} layanan yang menyala')
    rows = []
    for s in sorted(set(day) | set(b7), key=lambda s: -b1[s]):
        v, w = [x for _, x in day.get(s, [])], collections.defaultdict(list)
        for t, x in week.get(s, []):
            w[int((NOW.timestamp() - t) // 86400)].append(x)
        floor = ' '.join(f'{min(w[d]):.0f}' if d in w else '-' for d in range(6, -1, -1))
        rows.append([S.get(s, {}).get('name', s[:8]), f'{day[s][-1][1]:.0f}' if s in awake else 'tidur', f'{statistics.median(v):.0f}' if v else '', f'{max(v):.0f}' if v else '',
                     f'{limit[s][-1][1]:.0f}' if s in limit else '', f'{b1[s] * 1000:.0f}', f'{b7[s] * 1000:.0f}', f'{b7[s] * USD_GB_MONTH:.2f}', floor])
    table(['layanan', 'kini', 'biasa24j', 'puncak24j', 'batas', 'tagih24j', 'tagih7h', '$/bln', 'terendah per hari (6 hari lalu .. hari ini)'], [r for r in rows if float(r[6]) >= 5])
    print(f'  (tidak ditulis: {sum(float(r[6]) < 5 for r in rows)} layanan di bawah 5 MB rata-rata. Puncak menjumlah dua salinan saat pemasangan ulang.)')
    print(f'\nLonjakan >= {RISE_MB} MB sejak {wib(start)} WIB:')
    out = [[S.get(s, {}).get('name', s[:8]), wib(D.datetime.fromtimestamp(t, UTC), '%H:%M'), f'{lo:.0f} -> {hi:.0f}', wib(D.datetime.fromtimestamp(at, UTC), '%H:%M'), f'{least:.0f}', f'{last:.0f}' if s in awake else 'tidur',
            'ya' if least < lo + (hi - lo) * .3 else 'BELUM', same_hour(week.get(s, []), at), 'DEKAT BATAS' if s in limit and hi > .9 * limit[s][-1][1] else '']
           for s, v in day.items() for t, lo, hi, at, last, least in rises(v, start)]
    count, big = collections.Counter(r[0] for r in out), {}
    for r in out:       # satu baris per layanan: yang terbesar, dan yang belum turun lagi
        big[r[0], r[6]] = max(big.get((r[0], r[6]), r), r, key=lambda r: float(r[2].split()[2]) - float(r[2].split()[0]))
    out = [[*r[:2], f'{count[r[0]]}x', *r[2:]] for r in big.values()]
    table(['layanan', 'mulai', 'kali', 'terbesar MB', 'puncak', 'terendah sesudah', 'kini', 'turun lagi', 'jam yang sama', ''], out) if out else print('  tidak ada')
    print('\nPemasangan ulang sejak 20 menit sebelumnya:')
    d, runs = [], collections.Counter()
    for x in got['deploys']:
        name = S.get(x['serviceId'], {}).get('name', '?')
        if name.endswith('-runner'): runs[name] += 1        # pekerjaan sesi lain, bukan layanan
        else: d.append([name, wib(x['createdAt']), x['status'], ((x['meta'] or {}).get('commitHash') or 'unggahan')[:9], ((x['meta'] or {}).get('commitMessage') or '').split('\n')[0]])
    if runs: print('  pekerjaan sekali jalan: ' + ', '.join(f'{k} {n}x' for k, n in runs.items()))
    table(['layanan', 'jam', 'status', 'commit', 'pesan'], d) if d else print('  tidak ada')


# ---------- B. pembaruan data ----------
def ticks(cron, start, end):
    """Menit-menit UTC yang ditunjuk sebuah jadwal cron lima bagian di antara dua waktu."""
    def part(x, lo, hi):
        out = set()
        for p in x.split(','):
            p, _, step = p.partition('/'); a, _, b = p.partition('-')
            lo_, hi_ = (lo, hi) if a == '*' else (int(a), int(b or (hi if step else a)))
            out |= set(range(lo_, hi_ + 1, int(step or 1)))
        return out
    m, h, dom, mon, dow = (part(x, *r) for x, r in zip(cron.split(), ((0, 59), (0, 23), (1, 31), (1, 12), (0, 7))))
    # Jadwal Railway dalam UTC, sedangkan TEMUAN.md menulis waktunya dalam WIB.
    t, out = start.astimezone(UTC).replace(second=0, microsecond=0) + D.timedelta(minutes=1), []
    while t <= end:
        if t.minute in m and t.hour in h and t.day in dom and t.month in mon and (t.isoweekday() % 7 in dow or t.isoweekday() in dow):
            out.append(t)
        t += D.timedelta(minutes=1)
    return out


def crons(S, start, runs):
    print(f'\n## B. JADWAL yang jatuh tempo (tiap jadwal dinilai {SETTLE} menit sesudah jamnya; jadwal dibaca dari Railway)')
    rows, gap = [], D.timedelta(minutes=SETTLE)
    for s, ex in runs.items():
        for t in ticks(S[s]['cronSchedule'], start - gap, NOW - gap):
            e = next((e for e in reversed(ex) if -120 <= (when(e['createdAt']) - t).total_seconds() <= 1500), None)
            state = 'TIDAK JALAN' if not e else 'MASIH JALAN' if not e['completedAt'] else e['status'] if not e['exitCode'] else f"{e['status']} kode {e['exitCode']}"
            rows.append([S[s]['name'], wib(t), wib(e['createdAt'], '%H:%M') if e else '', f"{(when(e['completedAt']) - when(e['createdAt'])).total_seconds() / 60:.1f} mnt" if e and e['completedAt'] else '', {'EXITED': 'selesai'}.get(state, state)])
    fine = collections.defaultdict(list)
    for r in sorted(rows, key=lambda r: r[1]):
        if r[4] == 'selesai': fine[r[0]].append(r)
    if fine: print('Selesai: ' + '; '.join(f"{k} {', '.join(r[1][6:] for r in v)} (terlama {max(float(r[3].split()[0]) for r in v):.1f} mnt)" for k, v in fine.items()))
    bad = [r for r in rows if r[4] != 'selesai']
    if bad: print('PERLU DILIHAT:'); table(['layanan', 'jadwal WIB', 'mulai', 'lama', 'hasil'], bad)
    if not rows: print('  tidak ada jadwal yang jatuh tempo')
    last = [[S[s]['name'], S[s]['cronSchedule'], wib(ex[0]['createdAt']), ex[0]['status']] for s, ex in runs.items() if ex]
    print('Terakhir berjalan (jadwal dalam UTC):'); table(['layanan', 'jadwal', 'mulai WIB', 'hasil'], sorted(last))


QUERIES = {
    'Harga saham per hari (semua kolom sesudah "sama" seharusnya kosong)': '''
WITH d AS (SELECT DISTINCT date FROM "Price_Stock_Indonesia_IDX" WHERE date > current_date - 25 ORDER BY 1 DESC LIMIT 8),
p AS (SELECT trim(ticker) t, date, open o, high h, low l, close c, volume v, lag(close) OVER w pc, (open, high, low, close, volume) = (lag(open) OVER w, lag(high) OVER w, lag(low) OVER w, lag(close) OVER w, lag(volume) OVER w) AND volume > 0 same
  FROM "Price_Stock_Indonesia_IDX" WHERE date >= (SELECT min(date) FROM d) WINDOW w AS (PARTITION BY ticker ORDER BY date)),
f1 AS (SELECT date, count(*) n FROM "Feature_01_Stock_Daily" WHERE date IN (SELECT date FROM d) GROUP BY 1),
f4 AS (SELECT trade_date, count(*) n FROM "Feature_04_Technical_Indicator" WHERE timeframe = 'Daily' AND trade_date IN (SELECT date FROM d) GROUP BY 1),
q AS (SELECT session_date, string_agg(stocks::text || CASE WHEN status <> 'COMPLETE' THEN ' ' || status ELSE '' END, '/' ORDER BY timeframe) n FROM price_stock_idx_intraday_quality WHERE session_date IN (SELECT date FROM d) GROUP BY 1)
SELECT p.date::text tanggal, count(*) harga, max(f1.n) f01, max(f4.n) f04, max(q.n) "intraday 15m/1h/4h/5m", count(*) FILTER (WHERE same) sama,
  count(*) FILTER (WHERE c IS NULL OR least(o, h, l, c) <= 0 OR h < l OR c > h OR c < l) nol_rusak,
  string_agg(CASE WHEN c / nullif(pc, 0) - 1 > CASE WHEN pc <= 200 THEN .355 WHEN pc <= 5000 THEN .255 ELSE .205 END OR c / nullif(pc, 0) - 1 < -.155 THEN t || ' ' || round((c / pc - 1) * 100) || '%' END, ', ') lompat
FROM p LEFT JOIN f1 USING (date) LEFT JOIN f4 ON f4.trade_date = p.date LEFT JOIN q ON q.session_date = p.date WHERE p.date > (SELECT min(date) FROM d) GROUP BY 1 ORDER BY 1''',
    'Harga penutupan 3 hari terakhir dibanding candle intraday terakhir dan tabel turunan (beda seharusnya kosong)': '''
SELECT p.date::text tanggal, count(*) harga, count(i.close) ada_intraday, string_agg(CASE WHEN i.close <> p.close THEN trim(p.ticker) || ' ' || p.close::float || '/' || i.close::float END, ', ') beda_intraday,
  string_agg(CASE WHEN f.close <> p.close THEN trim(p.ticker) END, ', ') beda_f01, string_agg(CASE WHEN g.close <> p.close::float THEN trim(p.ticker) END, ', ') beda_f04
FROM "Price_Stock_Indonesia_IDX" p
LEFT JOIN LATERAL (SELECT close FROM price_stock_idx_intraday_5m x WHERE x.ticker = p.ticker AND x.timeframe = '5m' AND x.session_date = p.date ORDER BY bar_time DESC LIMIT 1) i ON true
LEFT JOIN "Feature_01_Stock_Daily" f ON f.ticker = trim(p.ticker) AND f.date = p.date
LEFT JOIN "Feature_04_Technical_Indicator" g ON g.ticker = trim(p.ticker) AND g.trade_date = p.date AND g.timeframe = 'Daily'
WHERE p.date > current_date - 5 GROUP BY 1 ORDER BY 1''',
    'Obligasi per hari': '''
SELECT date::text tanggal, "Country" negara, count(*) baris, count(DISTINCT ticker) seri, count(*) FILTER (WHERE NOT is_final) belum_final, count(*) FILTER (WHERE close IS NULL OR close <= 0 OR high < low) rusak
FROM "Price_Fixed_Income" WHERE date > current_date - 8 GROUP BY 1, 2 ORDER BY 2, 1''',
    'Tanggal terakhir': '''
SELECT (SELECT max("Date")::text FROM "IDX_Broker_Summary") broker, (SELECT max(date)::text FROM "Price_Stock_Indonesia_IDX") harga, (SELECT max(date)::text FROM "Feature_08_Group_Daily") sektor_f08,
  (SELECT string_agg(ticker || ' ' || timeframe || ' x' || ratio || ' sejak ' || first_seen, ', ') FROM price_scale_break WHERE resolved_on IS NULL) skala_harga_belum_beres,
  (SELECT string_agg(trim(ticker) || ' ' || event_type || ' ' || ratio_old || ':' || ratio_new || ' ex ' || ex_date, ', ') FROM idx_event_annotation WHERE ex_date BETWEEN current_date - 7 AND current_date + 3 AND event_type ~ 'SPLIT|BONUS|RIGHT') aksi_korporasi_7_hari,
  (SELECT count(*) FROM intraday_feature_queue WHERE status NOT IN ('DONE', 'COMPLETED')) antrean_intraday''',
}
SINCE_QUERIES = {
    'Catatan pembaruan sejak pemeriksaan terakhir': '''
SELECT * FROM (
 SELECT finished_at t, 'harga ' || asset_type apa, run_type jenis, update_for_date::text untuk, expected_symbols perlu, updated_symbols masuk, missing_symbols hilang, status, left(last_error, 110) sebab FROM "Monitoring_Price_ALL" WHERE finished_at > '{s}'
 UNION ALL SELECT finished_at, 'obligasi ' || market_code, run_type, target_date::text, expected_series, updated_series, missing_series, status, left(last_error, 110) FROM "Monitoring_Fixed_Income" WHERE finished_at > '{s}'
 UNION ALL SELECT m.updated_at, 'indikator F04', run_type, update_for_date::text, eligible_tickers, completed_tickers, failed_tickers + blocked_tickers, m.status,
   (SELECT left(string_agg(ticker || ': ' || last_error, '; '), 110) FROM "Monitoring_Feature04_Ticker" k WHERE k.execution_id = m.execution_id AND k.status = 'FAILED') FROM "Monitoring_Feature04" m WHERE m.updated_at > '{s}') x ORDER BY t''',
    'Pemberitahuan Telegram yang gagal terkirim': '''SELECT created_at, source_table, notification_type, send_status, left(last_error, 90) sebab FROM "Telegram_Notification_Log" WHERE created_at > '{s}' AND send_status <> 'SENT' ORDER BY 1''',
}


# ---------- integritas skala harga (user 2026-12-31: "mendeteksi seperti case PKPK yang mana ada split terjadi kemarin tapi di saat kita masih mereflect data harga yang lama") ----------
# Tanpa nama saham dan hampir tanpa ambang: sebuah rata-rata tidak mungkin di luar rentang angka yang dirata-rata, dan candle pendek tidak mungkin di luar candle hariannya. Dijalankan satu per satu
# (TEMUAN.md T14), dan bar intraday 60 hari hanya dibaca untuk saham yang baru punya aksi atau patahan skala.
ACTED = """SELECT ticker::text t FROM idx_event_annotation WHERE ex_date BETWEEN current_date - 60 AND current_date + 1 AND event_type ~ 'SPLIT|BONUS|RIGHT|STOCK_DIVIDEND'
  UNION SELECT ticker FROM price_scale_break WHERE last_seen > current_date - 60"""
OUTSIDE = """SELECT trim(p.ticker) saham, p.date::text tanggal, '{tf}' candle, count(*) jumlah, min(i.low)::float || ' - ' || max(i.high)::float rentang_candle, min(p.low)::float || ' - ' || max(p.high)::float rentang_harian
  FROM "Price_Stock_Indonesia_IDX" p JOIN price_stock_idx_intraday_{tf} i ON i.ticker = p.ticker AND i.timeframe = '{tf}' AND i.bar_time >= p.date AND i.bar_time < p.date + 1
  WHERE p.date > current_date - {days} AND {who} AND (i.close < p.low * .97 OR i.close > p.high * 1.03) GROUP BY 1, 2"""
INTEGRITY = {
    'Rata-rata harga beli broker di luar rentang harga periodenya (lot dan harga beda skala; "tertulis" = untung-rugi yang tampil di situs)': '''
WITH k AS (SELECT ticker, period_key, period_start, as_of, last_close, held_cost / held_lots modal FROM "Feature_09_Broker_Stock"
  WHERE show_key = 'all' AND investor_key = 'all' AND period_key IN ('1M', '3M') AND held_lots > 0),
r AS (SELECT k.ticker, k.period_key, min(p.low) lo, max(p.high) hi FROM k JOIN "Price_Stock_Indonesia_IDX" p ON p.ticker = k.ticker AND p.date BETWEEN k.period_start AND k.as_of WHERE p.date > current_date - 130 GROUP BY 1, 2)
SELECT k.ticker saham, k.period_key periode, round(modal::numeric, 1) modal, lo::float terendah, hi::float tertinggi, last_close::float harga, round((last_close / modal * 100 - 100)::numeric, 1) || '%' tertulis
FROM k JOIN r USING (ticker, period_key) WHERE modal < lo * .99 OR modal > hi * 1.01 ORDER BY 1, 2''',
    'Candle intraday di luar rentang candle hariannya: semua saham, 1h, 7 hari': OUTSIDE.format(tf='1h', days=7, who='true'),
    'Sama, 60 hari dan empat timeframe, untuk saham yang baru punya aksi korporasi atau patahan skala': f'WITH a AS ({ACTED}) ' + ' UNION ALL '.join(
        OUTSIDE.format(tf=tf, days=60, who='p.ticker IN (SELECT t FROM a)') for tf in ('5m', '15m', '1h', '4h')) + ' ORDER BY 1, 2, 3',
    'SMA tersimpan di luar rentang penutupan yang dirata-rata (indikator belum dihitung ulang sesudah riwayatnya berubah)': '''
WITH p AS (SELECT trim(ticker) t, date, close c, row_number() OVER (PARTITION BY ticker ORDER BY date DESC) r FROM "Price_Stock_Indonesia_IDX" WHERE date > current_date - 1100),
g AS (SELECT t, max(date) d, count(*) n, min(c) FILTER (WHERE r <= 20) l20, max(c) FILTER (WHERE r <= 20) h20, min(c) FILTER (WHERE r <= 50) l50, max(c) FILTER (WHERE r <= 50) h50 FROM p GROUP BY 1)
SELECT f.ticker saham, f.trade_date::text tanggal, round(sma_20::numeric, 1) sma_20, l20::float || ' - ' || h20::float rentang_20, round(sma_50::numeric, 1) sma_50, l50::float || ' - ' || h50::float rentang_50
FROM g JOIN "Feature_04_Technical_Indicator" f ON f.ticker = g.t AND f.trade_date = g.d AND f.timeframe = 'Daily'
WHERE n >= 50 AND (sma_20 NOT BETWEEN l20 * .999 AND h20 * 1.001 OR sma_50 NOT BETWEEN l50 * .999 AND h50 * 1.001) ORDER BY 1''',
    'Lompatan harga harian lebih dari 36% dalam setahun (melebihi batas bursa: riwayat harga patah)': '''
WITH p AS (SELECT trim(ticker) t, date, close c, lag(close) OVER w pc, lag(date) OVER w pd FROM "Price_Stock_Indonesia_IDX" WHERE date > current_date - 370 WINDOW w AS (PARTITION BY ticker ORDER BY date))
SELECT t saham, pd::text dari, date::text ke, pc::float sebelum, c::float sesudah, round((c / pc * 100 - 100)::numeric, 1) || '%' berubah FROM p WHERE pc > 0 AND (c / pc > 1.36 OR c / pc < .64) ORDER BY 3 DESC LIMIT 20''',
    'Jumlah saham tersirat (kapitalisasi / harga) yang berubah lalu kembali lagi, 15 hari: kapitalisasi hari itu salah': '''
WITH p AS (SELECT trim(ticker) t, date, market_cap / nullif(close, 0) s, lag(market_cap / nullif(close, 0)) OVER w ps, lead(market_cap / nullif(close, 0)) OVER w ns FROM "Price_Stock_Indonesia_IDX" WHERE date > current_date - 15 WINDOW w AS (PARTITION BY ticker ORDER BY date))
SELECT date::text tanggal, count(*) saham, count(*) FILTER (WHERE s / ps NOT BETWEEN .8 AND 1.25) "beda di atas 20%", (array_agg(t || ' x' || round((s / ps)::numeric, 2) ORDER BY abs(ln(s / ps)) DESC))[1:6]::text terbesar
FROM p WHERE s / ps NOT BETWEEN .98 AND 1.02 AND ns / ps BETWEEN .99 AND 1.01 GROUP BY 1 ORDER BY 1''',
    'Aksi korporasi yang mengubah skala harga, 30 hari terakhir sampai 14 hari ke depan': '''
SELECT trim(e.ticker) saham, e.event_type aksi, e.ratio_old::float || ':' || e.ratio_new::float rasio, e.ex_date::text ex, b.close::float "harga sebelum ex", a.close::float "harga di ex", k.ratio::float "patahan tersisa",
  CASE WHEN e.ex_date > current_date THEN 'akan datang' WHEN e.ex_date > (SELECT max("Date") FROM "IDX_Broker_Summary") THEN 'data broker belum sampai ex' ELSE 'data broker melewati ex' END broker
FROM idx_event_annotation e LEFT JOIN LATERAL (SELECT close FROM "Price_Stock_Indonesia_IDX" p WHERE p.ticker = e.ticker AND p.date < e.ex_date ORDER BY date DESC LIMIT 1) b ON true
LEFT JOIN LATERAL (SELECT close FROM "Price_Stock_Indonesia_IDX" p WHERE p.ticker = e.ticker AND p.date >= e.ex_date ORDER BY date LIMIT 1) a ON true
LEFT JOIN price_scale_break k ON k.ticker = e.ticker AND k.resolved_on IS NULL
WHERE e.ex_date BETWEEN current_date - 30 AND current_date + 14 AND e.event_type ~ 'SPLIT|BONUS|RIGHT|STOCK_DIVIDEND' ORDER BY e.ex_date''',
}


def integrity():
    """Satu per satu, supaya tidak berebut dengan situs; tiap jawaban disertai lamanya."""
    out = {}
    for k, q in INTEGRITY.items():
        t = D.datetime.now(UTC)
        try: out[k] = (sql(q), None, (D.datetime.now(UTC) - t).total_seconds())
        except Exception as e: out[k] = (None, e, (D.datetime.now(UTC) - t).total_seconds())
    k, t = 'Aksi korporasi dari berita (SYSTEM_HEALTH.md bagian 4) yang tidak ada atau berbeda tanggal di database', D.datetime.now(UTC)
    try: out[k] = (calendar(), None, (D.datetime.now(UTC) - t).total_seconds())
    except Exception as e: out[k] = (None, e, 0)
    return out


def show_integrity(found):
    print('\n## B2. INTEGRITAS SKALA HARGA (semua bagian seharusnya "tidak ada", kecuali daftar aksi korporasi)')
    for k, (got, bad, took) in found.items():
        print(f'\n{k} [{took:.1f} dtk]:')
        if bad: print(f'  TIDAK TERBACA: {bad}')
        elif got[1]: table(got[0], got[1][:25], 110); print(f'  ({len(got[1])} baris)' if len(got[1]) > 25 else '', end='')
        else: print('  tidak ada')


def questions(start):
    if sql(f"SELECT to_regclass('{VIEW}')")[1][0][0] is None:       # ditanya dulu, supaya log Postgres tidak berisi error dari pemeriksaan ini
        raise RuntimeError('does not exist')
    return sql(f"SELECT * FROM {VIEW} WHERE asked_at > '{iso(start)}' ORDER BY asked_at")


def show_sql(name, f):
    print(f'\n{name}:')
    try:
        head, rows = f.result()
        table(head, [[wib(v) if isinstance(v, str) and re.match(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d.*Z$', v) else v for v in r] for r in rows], 160) if rows else print('  tidak ada')
    except Exception as e:
        print(f'  TIDAK TERBACA: {e}')


# ---------- D. dampak perubahan yang dipasang (TEMUAN.md bagian 6) ----------
SITES = {'beta': 'https://edge-bff-dev.up.railway.app/ready', 'live': 'https://app.edgefinance.id/ready'}


def stopped():
    d = graphql('''query($p:String!){ project(id:$p){environments{edges{node{name serviceInstances{edges{node{serviceName cronSchedule sleepApplication
        activeDeployments{deploymentStopped}}}}}}}} }''', {'p': PROJECT})
    return sorted(i['node']['serviceName'] for e in d['project']['environments']['edges'] for i in e['node']['serviceInstances']['edges']
                  if not i['node']['cronSchedule'] and not i['node']['sleepApplication'] and i['node']['activeDeployments'] and all(a['deploymentStopped'] for a in i['node']['activeDeployments']))


def answers(url):
    t = D.datetime.now(UTC)
    try: code = urllib.request.urlopen(url, timeout=20).status
    except urllib.error.HTTPError as e: code = e.code
    except Exception as e: code = type(e).__name__
    return f'{code} dalam {(D.datetime.now(UTC) - t).total_seconds():.1f} dtk'


def impact(S, F, runs, start):
    print('\n## D. DAMPAK PERUBAHAN (bandingkan dengan TEMUAN.md bagian 6)')
    print('Situs menjawab: ' + ', '.join(f'{k} {f.result()}' for k, f in F['sites'].items()))
    print('Sengaja berhenti (terbaca dari Railway): ' + (', '.join(F['stopped'].result()) or 'tidak ada'))
    by = collections.defaultdict(list)
    for l in F['clean'].result():
        m = re.search(r'PG_RESTART (\{.*\})', l['msg'])
        if m: by[json.loads(m[1]).get('database') or 'Postgres'].append((l['t'], json.loads(m[1])))
    print('Pembersih cache sejak pemeriksaan terakhir:' + ('' if by else ' tidak ada giliran'))
    for name, rows in by.items():
        n = collections.Counter(d['action'] for _, d in rows if d.get('action'))
        why = collections.Counter(x for _, d in rows if d.get('action') == 'skipped' for x in d.get('reasons') or [d.get('reason')])
        drops = ', '.join(f"{wib(t, '%H:%M')} dari {(d.get('memory_gb') or 0) * 1000:.0f} MB" for t, d in rows if d.get('action') == 'evicted')
        print(f"  {name}: {dict(n)}; alasan dilewati {dict(why)}; dibuang: {drops or '-'}")
    rows = []           # setiap jalan pekerjaan terjadwal, juga yang dipicu, dibanding jalan pada jam yang mirip di hari-hari sebelumnya
    for s, ex in runs.items():
        took = [(when(e['createdAt']), (when(e['completedAt']) - when(e['createdAt'])).total_seconds() / 60) for e in ex if e['completedAt']]
        clock = lambda t: t.hour * 60 + t.minute
        for t, m in took:
            if t < start - D.timedelta(hours=1): continue
            old = [x for u, x in took if u.date() < t.date() and abs(clock(u) - clock(t)) <= 40]
            if m >= 3 or old and m > 3 * max(old):
                rows.append([S[s]['name'], wib(t), f'{m:.1f}', f'{statistics.median(old):.1f} (terlama {max(old):.1f}, {len(old)} jalan)' if old else 'belum ada pembanding',
                             'LEBIH LAMA' if old and m > 1.5 * max(old) and m > max(old) + 3 else ''])
    print('Lama pekerjaan (menit):'); table(['layanan', 'mulai', 'kini', 'biasanya di jam ini', ''], sorted(rows, key=lambda r: r[1])) if rows else print('  tidak ada pekerjaan 3 menit atau lebih')
    cpu, week = F['cpu'].result(), F['cpu7'].result()
    for s, v in S.items():
        if v['name'] in ('Postgres', 'Postgres-Assets'):
            now = [x / 1000 for t, x in cpu.get(s, []) if t >= start.timestamp()]
            hours = {(D.datetime.fromtimestamp(t, UTC).hour) for t, _ in cpu.get(s, []) if t >= start.timestamp()}
            old = [x / 1000 for t, x in week.get(s, []) if D.datetime.fromtimestamp(t, UTC).hour in hours and t < start.timestamp() - 3600]
            if now and old: print(f"  prosesor {v['name']}: tertinggi {max(now):.2f} inti, 7 hari terakhir di jam yang sama {max(old):.2f}")


# ---------- log ----------
BAD = re.compile(r'fail|error|refus|unread|left_out|unavailable|crash|killed|out of memory', re.I)
NOISE = re.compile(r'\bINFO\b|level=info|\] LOG:|^OUT |^\s*$')
def trouble(S, found):
    print('\n## LOG: error dan kegagalan sejak pemeriksaan terakhir (semua layanan)')
    n, sample = collections.Counter(), {}
    for l in found:
        if S.get(l['s'], {}).get('name', '').endswith(('-runner', 'pgweb')): continue       # pekerjaan sekali jalan milik sesi lain, dan pembacaan ini sendiri
        event = str(l['a'].get('event') or '')
        said = event if BAD.search(event) else l['msg'] if (l['sev'] == 'error' or BAD.search(l['msg'])) and not NOISE.search(l['msg']) else ''
        if not said and l['a'].get('error') not in (None, '', 'null', []) or l['a'].get('refused_at'):
            said = event or 'error'
        if said:
            k = (S.get(l['s'], {}).get('name', '?'), re.sub(r'[\d:.\-]{3,}', '#', said)[:110])
            n[k] += 1; sample[k] = (l['t'], ' '.join(f'{a}={v}' for a, v in l['a'].items() if a not in ('event', 'ts', 'level'))[:150])
    table(['layanan', 'apa', 'kali', 'terakhir', 'contoh'], [[*k, c, wib(sample[k][0], '%H:%M'), sample[k][1]] for k, c in n.most_common(25)], 150) if n else print('  tidak ada')


def feeds(S, F):
    name = {v['name']: k for k, v in S.items()}
    def last(events, service, event): return next((l for l in reversed(events) if l['s'] == name.get(service) and l['a'].get('event') == event), None)
    def line(label, l, *keys): print(f'  {label}: ' + (wib(l['t']) + ' ' + ' '.join(f"{k}={str(l['a'].get(k))[:60]}" for k in keys) if l else 'TIDAK ADA DI LOG 26 JAM TERAKHIR'))
    e = F['events'].result()
    print('\nPenerbitan (catatan terakhir tiap pekerjaan):')
    line('data saham diterbitkan', last(e, 'terminal-publisher', 'done'), 'mode', 'files_written', 'tickers', 'fixed_income', 'seconds', 'broker_behind_sessions')
    line('pemeriksaan penerbit', last(e, 'terminal-publisher', 'check'), 'run_time', 'published', 'last_published')
    line('kripto diambil', last(e, 'asset-price-cron', 'JOB_DONE'))
    line('kripto diterbitkan', last(e, 'asset-publisher', 'published'), 'price_through', 'assets', 'files_written')
    line('kripto, putaran terakhir', last(e, 'asset-publisher', 'mode_done'), 'seconds')
    scans = [l for l in F['scans'].result() if str(l['a'].get('path')).startswith('/v1/patterns/')]
    hours = collections.Counter(wib(l['t'], '%d/%m %H') + ':xx' for l in scans)
    print('  Pattern Scan, jawaban pattern-worker per jam (26 jam): ' + (', '.join(f'{h} {c}x' for h, c in sorted(hours.items())) or 'tidak ada; wajar bila datanya belum berubah'))
    print('  Isi harga kripto (Postgres-Assets) TIDAK TERBACA dari sini: hanya lognya yang diperiksa.')


# ---------- C. mesin Screener ----------
def engines(S, F, start):
    print('\n## C. MESIN SCREENER')
    made, asks, web = F['tables'].result(), F['asks'].result(), F['http'].result()
    for s in (k for k, v in S.items() if v['name'].startswith('screener-table')):
        t = next((l for l in reversed(made) if l['s'] == s and l['a'].get('event') == 'table'), None)
        print(f"{S[s]['name']}: " + (f"tabel {t['a']['id']} dibuat {wib(t['t'])}, {t['a']['stocks']} saham, {t['a']['series']} deret, {sum(t['a']['seconds'].values()):.0f} detik" if t else 'TIDAK ADA TABEL BARU DI LOG 4 HARI TERAKHIR'))
        for l in [l for l in made if l['s'] == s and l['a'].get('event') != 'table' and when(l['t']) > start][-5:]:
            print(f"   {wib(l['t'])} {l['a']['event']} " + ' '.join(f'{k}={v}' for k, v in l['a'].items() if k not in ('event', 'ts'))[:220])
        a = [l['a'] for l in asks if l['s'] == s]
        if a:
            ms = sorted(x['ms'] for x in a)
            print(f"   pertanyaan ke AI: {len(a)}, jenis {dict(collections.Counter(x.get('kind') for x in a))}, lama tengah {ms[len(ms) // 2] / 1000:.1f} dtk, terlama {ms[-1] / 1000:.1f} dtk, "
                  f"dicoba ulang {sum(x.get('tries', 1) > 1 for x in a)}, ditolak formulirnya {dict(collections.Counter(str(x['refused_at']) for x in a if x.get('refused_at')))}, biaya ${sum(x.get('usd') or 0 for x in a):.3f}")
        bad = collections.Counter((l['a'].get('route'), l['a'].get('status')) for l in web if l['s'] == s)
        print(f"   permintaan yang ditolak/gagal: {', '.join(f'{r} {c} ({n}x)' for (r, c), n in bad.items()) or 'tidak ada'}")
    print('\nPertanyaan orang (tanpa identitas; JANGAN disalin ke Git atau pemberitahuan):')
    try:
        head, rows = F['questions'].result()
        for r in rows:
            print('  - ' + json.dumps(dict(zip(head, r)), ensure_ascii=False)[:2500])
        print(f'  {len(rows)} pertanyaan')
    except Exception as e:
        print(f"  BELUM BISA DIBACA ({'view belum dibuat: menunggu izin user' if 'does not exist' in str(e) else e})")


def health(): return (HEALTH.read_text() if HEALTH.exists() else '')


def cells(part): return [[x.strip() for x in l.strip().strip('|').split('|')] for l in part.split('\n') if l.startswith('| ')]


def doc_gaps(text, found):
    """Yang belum diperbarui di SYSTEM_HEALTH.md (user 2026-12-31: "we need to ensure that this document di-update terus setiap kali that you check in")."""
    m = re.search(r'^Pemeriksaan terakhir: *(\S+)', text, re.M)
    if not m: return ['baris "Pemeriksaan terakhir" tidak ada']
    part = {k[0]: k + v for k, v in re.findall(r'^## (\d\..*?\n)(.*?)(?=^## |\Z)', text, re.M | re.S)}
    at = when(m[1]).astimezone(WIB).replace(second=0, microsecond=0); out = []
    day = re.search(r'\((\d\d/\d\d/\d{4} \d\d:\d\d) WIB\)', part['1'])
    if not day or D.datetime.strptime(day[1], '%d/%m/%Y %H:%M').replace(tzinfo=WIB) < at: out.append('bagian 1 lebih tua dari pemeriksaan terakhir')
    if not any(c[0] == wib(at) for c in cells(part['6'])): out.append(f'bagian 6 belum punya baris untuk pemeriksaan {wib(at)}')
    for c in cells(part['2']):
        age = {'3 jam': 0, 'harian': 26, 'mingguan': 24 * 8}.get(c[3])
        if age is None or c[4] == '-': continue
        t = D.datetime.strptime(f'{at.year}/{c[4]}', '%Y/%d/%m %H:%M').replace(tzinfo=WIB)
        if t > at + D.timedelta(days=30): t = t.replace(year=at.year - 1)
        if t > D.datetime.now(WIB): out.append(f'bagian 2: {c[0]} dicek {c[4]}, waktu yang belum terjadi')
        if t < at - D.timedelta(hours=age): out.append(f'bagian 2: {c[0]} terakhir dicek {c[4]}, seharusnya {c[3]}')
    for c in cells(found.split('\n## 1.', 1)[-1].split('\n## 2.', 1)[0]):
        if re.fullmatch(r'T\d+', c[0]) and re.match(r'BARU|DISELIDIKI|MENUNGGU', c[-1]) and not re.search(rf'\b{c[0]}\b', part['5']): out.append(f'{c[0]} masih {c[-1][:30]!r} tetapi tidak ada di bagian 5')
    return out


def due(text):
    """Baris harian dan mingguan di bagian 2 yang waktunya sudah lewat, untuk dikerjakan pada pemeriksaan ini."""
    out = []
    for c in cells(text.split('\n## 2.', 1)[-1].split('\n## 3.', 1)[0]):
        age = {'harian': 20, 'mingguan': 24 * 7 - 4}.get(c[3])
        if not age: continue
        t = None if c[4] == '-' else D.datetime.strptime(f'{NOW.astimezone(WIB).year}/{c[4]}', '%Y/%d/%m %H:%M').replace(tzinfo=WIB)
        if t and t > NOW + D.timedelta(days=30): t = t.replace(year=t.year - 1)
        if not t or t < NOW - D.timedelta(hours=age): out.append(f'{c[0]} {c[1]}')
    return out


def calendar():
    """Aksi di bagian 4 SYSTEM_HEALTH.md (dari berita) yang belum ada di database, 30 hari ke belakang dan seterusnya."""
    want = [c for c in cells(health().split('\n## 4.', 1)[-1].split('\n## 5.', 1)[0]) if re.fullmatch(r'[A-Z]{4}', c[0]) and re.fullmatch(r'STOCK_SPLIT|REVERSE_SPLIT|BONUS_SHARE|STOCK_DIVIDEND|RIGHT_ISSUE', c[1])
            and re.fullmatch(r'\d{4}-\d\d-\d\d', c[3]) and D.date.fromisoformat(c[3]) > NOW.date() - D.timedelta(days=30)]
    have = {(t, e): x for t, e, x in sql("SELECT trim(ticker), event_type, max(ex_date)::text FROM idx_event_annotation WHERE ex_date > current_date - 40 GROUP BY 1, 2")[1]}
    return ['saham', 'aksi', 'rasio', 'ex menurut berita', 'ex di database'], [[*c[:4], have.get((c[0], c[1])) or 'TIDAK ADA'] for c in want if have.get((c[0], c[1])) != c[3]]


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--since'); p.add_argument('--sql'); p.add_argument('--log'); p.add_argument('--memory'); p.add_argument('--integrity', action='store_true'); p.add_argument('--doc', action='store_true'); p.add_argument('--hours', type=float, default=2)
    a = p.parse_args(); ago = NOW - D.timedelta(hours=a.hours)
    if a.sql:
        return table(*sql(a.sql), 300)
    if a.doc:
        gaps, never = doc_gaps(health(), (HERE / 'TEMUAN.md').read_text()), [c[0] for c in cells(health().split('\n## 2.', 1)[-1].split('\n## 3.', 1)[0]) if len(c) > 4 and c[4] == '-']
        if never: print('Belum pernah dicek (sebutkan di laporan): ' + ', '.join(never))
        sys.exit('SYSTEM_HEALTH.md BELUM LENGKAP:\n  ' + '\n  '.join(gaps) if gaps else print('SYSTEM_HEALTH.md lengkap'))
    if a.integrity:
        return show_integrity(integrity())
    S = services()
    if a.log:
        for l in logs(a.log, ago):
            print(wib(l['t'], '%d/%m %H:%M:%S'), S.get(l['s'], {}).get('name', '?'), l['sev'], l['msg'][:300], ' '.join(f'{k}={v}' for k, v in l['a'].items() if k not in ('ts', 'level'))[:400])
        return
    if a.memory:
        sid = next(k for k, v in S.items() if v['name'] == a.memory)
        for t, v in metric(ago, 60, service=sid).get(sid, []):
            print(wib(D.datetime.fromtimestamp(t, UTC), '%d/%m %H:%M'), f'{v:.0f}')
        return
    note = health()
    m = re.search(r'^Pemeriksaan terakhir: *(\S+)', note, re.M)
    start = when(a.since) if a.since else when(m.group(1)) if m else NOW - D.timedelta(minutes=70)
    print(f'# PEMERIKSAAN {wib(NOW, "%d/%m/%Y %H:%M")} WIB, sejak {wib(start)} WIB\nUntuk SYSTEM_HEALTH.md: "Pemeriksaan terakhir: {NOW.astimezone(WIB).isoformat(timespec="seconds")}"')
    _HOST['h'] = next(v for v in S.values() if v['name'] == 'pgweb')['domains']['serviceDomains'][0]['domain']
    late, day = min(start, NOW - D.timedelta(hours=1)), NOW - D.timedelta(hours=26)
    with ThreadPoolExecutor(8) as x:
        F = {'day': x.submit(metric, min(start, NOW - D.timedelta(hours=24)), 60), 'week': x.submit(metric, NOW - D.timedelta(days=7), 900),
             'limit': x.submit(metric, NOW - D.timedelta(hours=2), 600, 'MEMORY_LIMIT_GB'), 'b1': x.submit(billed, 1), 'b7': x.submit(billed, 7),
             'disk': x.submit(metric, NOW - D.timedelta(days=7), 21600, 'DISK_USAGE_GB'), 'deploys': x.submit(deployments, start - D.timedelta(minutes=20)),
             'bad': x.submit(logs, 'failed OR error OR refused OR unavailable OR FAILED OR @level:error', start), 'events': x.submit(logs, '@event:done OR @event:check OR @event:JOB_DONE OR @event:published OR @event:mode_done', day),
             'scans': x.submit(logs, '@event:http AND @status:200 AND @method:GET', day), 'tables': x.submit(logs, '@event:table OR @event:TABLE_FAILED OR @event:file_left_out OR @event:state_unavailable', NOW - D.timedelta(days=4)),
             'asks': x.submit(logs, '@event:ask', start), 'http': x.submit(logs, '@event:http AND @status:>=400', start), 'questions': x.submit(questions, start),
             'stopped': x.submit(stopped), 'clean': x.submit(logs, 'PG_RESTART', start), 'cpu': x.submit(metric, late, 900, 'CPU_USAGE'),
             'cpu7': x.submit(metric, NOW - D.timedelta(days=7), 900, 'CPU_USAGE'), 'sites': {k: x.submit(answers, u) for k, u in SITES.items()}}
        F['integrity'] = x.submit(integrity)
        R = {s: x.submit(executions, s) for s, v in S.items() if v.get('cronSchedule')}
        Q = {k: x.submit(sql, v) for k, v in QUERIES.items()} | {k: x.submit(sql, v.format(s=iso(late))) for k, v in SINCE_QUERIES.items()}

        def part(name, f):      # satu bagian yang gagal dibaca tidak menghentikan yang lain, dan disebut
            try: f()
            except BaseException as e: print(f'\n!! BAGIAN "{name}" TIDAK TERBACA: {type(e).__name__}: {e}')
        part('memori', lambda: memory(S, start, {k: F[k].result() for k in ('day', 'week', 'limit', 'b1', 'b7', 'deploys')}))
        part('disk', lambda: print('\nDisk, 7 hari lalu -> kini (GB): ' + ', '.join(f"{S.get(s, {}).get('name')} {v[0][1] / 1000:.1f} -> {v[-1][1] / 1000:.1f}" for s, v in sorted(F['disk'].result().items(), key=lambda k: -(k[1] or [(0, 0)])[-1][1]) if v and v[-1][1] >= 1000)))
        part('jadwal', lambda: crons(S, start, {s: f.result() for s, f in R.items()}))
        for k, f in Q.items(): show_sql(k, f)
        part('integritas', lambda: show_integrity(F['integrity'].result()))
        part('penerbitan', lambda: feeds(S, F))
        part('log', lambda: trouble(S, F['bad'].result()))
        part('Screener', lambda: engines(S, F, start))
        part('dampak perubahan', lambda: impact(S, F, {s: f.result() for s, f in R.items()}, start))
    print('\nHarian atau mingguan yang jatuh tempo (SYSTEM_HEALTH.md bagian 2): ' + ('; '.join(due(note)) or 'tidak ada'))
    wrong = [c for c in cells(note.split('\n## 1.', 1)[-1].split('\n## 2.', 1)[0]) if len(c) == 5 and c[0] != 'Masalah']
    print(f'\nMASIH SALAH DI SITUS ({len(wrong)}): ' + ('laporan dan pemberitahuan HP diawali PERLU DILIHAT, dan semuanya disebut satu per satu:' if wrong else 'tidak ada'))
    for c in wrong: print('  - ' + '; '.join(f'{k} {v}' for k, v in zip(('', 'tampil:', 'benar:', 'sejak:', 'menunggu:'), c)))
    todo = note.split('\n## 5.', 1)[-1].split('\n## 6.', 1)[0]
    ask, wait = ([c for c in cells(x) if c[0] not in ('Id', 'Kapan')] for x in (todo.split('### 5.2')[0], todo.split('### 5.2')[-1].split('### 5.3')[0]))
    print(f'\nBELUM SELESAI: semua baris ini wajib disebut di laporan, di luar batas 10 baris (user 2026-12-31: "Setiap laporan harus mengikutsertakan pending item atau isu yang belum diadres")')
    print(f' Menunggu keputusan user ({len(ask)}):'); [print(f'  - {c[0]} {c[1]}; ditanyakan: {c[3]}') for c in ask]
    print(f' Menunggu waktu ({len(wait)}):'); [print(f'  - {c[0]}: {c[1][:170]}') for c in wait]
    print('\nWAJIB sesudah ini: perbarui SYSTEM_HEALTH.md (baris "Pemeriksaan terakhir", semua bagian) dan bukti di TEMUAN.md, jalankan watch.py --doc sampai "lengkap", commit, push.')
    print(f'\nSelesai dalam {(D.datetime.now(UTC) - NOW).total_seconds():.0f} detik.')


if __name__ == '__main__':
    main()
