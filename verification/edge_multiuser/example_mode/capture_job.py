"""EXEC-MU-ACCOUNTS 3e, the example mode as the user set it on 2026-11-21 (EXEC.md option A; ERRORS M527): builds the
example files of the tabs params.json names for its as_of (apps/terminal-publisher/examples.py: the files of each page's
opening view, cut at that date, every one checked for a later date) and writes them to edge_bff.example_files (migration
20261121_001), each tab's rows replaced whole in one transaction, then reads them back.

params.json: {"as_of": "2026-10-30", "tabs": ["radar"], "write": false}
  write false: builds and checks only; prints what it would write and writes nothing.
  with the tab "backtest", also "backtest": {"worker_url": ..., "releases": "releases.json", "built_on": the part of the
  worker's catalog the request is built on (backtest_catalog_job.py prints it), "request": the page's own request on
  it (backtest_request.ts)}; capture_backtest.json holds the example's. The worker's key goes as a Railway reference for
  the run only (RUN_JOB_EXTRA_VARS='BACKTEST_WORKER_KEY=${{backtest-worker.BACKTEST_WORKER_KEY}}') and
  apps/edge-bff/catalog/releases.json goes along as an extra (the items a run may read and the stored catalog shows: the
  released ones).
  with the tab "screener", also "screener": {} (optional "releases"): the screener-worker itself on its own input files
  cut at as_of (screener_capture.ts) runs first, on the tree screener_tree.sh stages (one extra named tree), in the node
  image (RUN_JOB_IMAGE=node), with releases.json as an extra; terminal-api's origin, the screener-worker's proxy key and
  every limit of apps/screener-worker/src/config.ts go as Railway references for the run only, for example
  RUN_JOB_EXTRA_VARS='TERMINAL_URL=${{screener-worker.TERMINAL_URL}} TERMINAL_PROXY_KEY=${{screener-worker.TERMINAL_PROXY_KEY}}
  SCREENER_THREADS=${{screener-worker.SCREENER_THREADS}} ...' (screener_vars.py prints the whole list from config.ts).

The reads are the publication's own statements (radar.build, its as-of variants), in a READ ONLY transaction; the write
is a second transaction. Prints OUT lines with names, row counts, byte sizes and the first 16 hex of each sha256, never a
value of the data (real market data stays out of Git and the logs), then VERDICT and JOB_DONE.

Run from the repository root (the publisher's modules go along as extras):
  scripts/onboarding/run_job.sh verification/edge_multiuser/example_mode/capture_job.py <params.json> <log> \
    apps/terminal-publisher/publisher.py apps/terminal-publisher/radar.py apps/terminal-publisher/watchlist.py \
    apps/terminal-publisher/overview.py apps/terminal-publisher/examples.py apps/terminal-publisher/sector.py \
    apps/terminal-publisher/corp_actions.py apps/terminal-publisher/broker_pnl.py apps/terminal-publisher/leaderboard.py \
    apps/terminal-publisher/fnstamp.py
(every local module publisher.py and examples.py import, and theirs.)
"""
import datetime
import gzip
import json
import os
import secrets
import subprocess
import sys
import time
import urllib.request

import psycopg

import examples
import publisher

p = json.load(open('params.json'))


def out(**kw):
    print('OUT ' + json.dumps(kw, default=str), flush=True)


# ---- the Backtest: one run of the page's own request on the real worker (examples.py backtest_files) -------------------
# The worker keeps one job at a time and drops the previous one's result when a new one starts, so the run starts only
# while no backtest of either site is queued or running (and the worker answers 409 BUSY to one that is).
BUSY_SQL = "SELECT count(*) FROM edge_bff.backtest_jobs WHERE state IN ('QUEUED', 'RUNNING')"
# the items a run may read: every item released to the live site (apps/edge-bff/catalog/releases.json), per kind the
# worker knows; no right (the point-in-time versions are refused)
ALLOW_KINDS = ('indicator', 'flow_indicator', 'candle_pattern', 'screener_metric')


def backtest_worker(url, key):
    def call(method, path, body=None):
        req = urllib.request.Request(url.rstrip('/') + path, method=method,
                                     data=None if body is None else json.dumps(body).encode(),
                                     headers={'x-backtest-worker-key': key, 'accept': 'application/json',
                                              **({} if body is None else {'content-type': 'application/json'})})
        with urllib.request.urlopen(req, timeout=120) as r:
            raw = r.read()
            return json.loads(gzip.decompress(raw) if r.headers.get('content-encoding') == 'gzip' else raw)
    return call


def backtest_extra(conn, spec, as_of):
    """The Backtest builder's request, the catalog part it was built on, run and catalog (params.json backtest:
    {request, built_on, worker_url, releases}). The run is made here, before the build's READ ONLY transaction (it may
    take minutes; no transaction waits on it), and only when the worker's catalog cut to the period holds the part
    (the builder checks it again)."""
    call = backtest_worker(spec['worker_url'], os.environ['BACKTEST_WORKER_KEY'])
    releases = json.load(open(spec.get('releases', 'releases.json')))
    allow = {k: sorted(i['id'] for i in releases['items'] if i['kind'] == k and i['stage'] == 'released') for k in ALLOW_KINDS}

    def run(request):
        if conn.execute(BUSY_SQL).fetchone()[0]:
            raise examples.ExampleError('a backtest of a user is queued or running: try the capture again later')
        job = 'bt_' + secrets.token_hex(16)
        call('POST', '/v1/jobs', {'job_id': job, 'request': request, 'context': {
            'job_id': job, 'prior_trials': [], 'rights': [], 'allow': allow, 'limits': {}}})
        for _ in range(600):
            st = call('GET', f'/v1/jobs/{job}')
            if st.get('state') in ('FINISHED', 'FAILED', 'CANCELLED'):
                break
            time.sleep(2)
        out(step='backtest_run', job=job, state=st.get('state'), duration_ms=st.get('duration_ms'),
            error=(st.get('error') or {}).get('code'))
        if st.get('state') != 'FINISHED':
            raise examples.ExampleError(f"the example's backtest ended {st.get('state')}: {(st.get('error') or {}).get('message')}")
        return call('GET', f'/v1/jobs/{job}/result')
    catalog = call('GET', '/v1/catalog')
    first = (spec['request'].get('period') or {}).get('from')
    where = examples.part_outside(spec['built_on'], catalog, first, as_of, releases)
    if where:
        raise examples.ExampleError(f'the request was built on a catalog the worker\'s does not hold at {where}: build '
                                    'it again on the worker\'s catalog (backtest_catalog_job.py, backtest_request.ts)')
    result = run(spec['request'])
    conn.commit()                                       # the busy check's transaction ends before the build's starts

    def ran(request):
        if request != spec['request']:
            raise examples.ExampleError('the builder asked for another request than the one run')
        return result
    return {'request': spec['request'], 'run': ran, 'catalog': catalog, 'built_on': spec['built_on'], 'releases': releases}


# ---- the Screener: the screener-worker itself on its own input files cut at the date (screener_capture.ts) -------------
# Its node part runs on the staged tree (screener_tree.sh, one extra named tree; RUN_JOB_IMAGE=node), with terminal-api's
# origin and the screener-worker's proxy key and limits as Railway references for the run only, never values.
SCREENER_NODE = ('node', '--experimental-strip-types', '--no-warnings=ExperimentalWarning', '--import',
                 './tree/apps/backtest-worker/loader/register.mjs', './tree/verification/edge_multiuser/example_mode/screener_capture.ts')


def screener_extra(spec, as_of):
    """The Screener builder's example and release file (params.json screener: {releases?}): the worker's answer on its
    input cut at as_of, for the context of the released items and no right, made before the build's READ ONLY
    transaction (no transaction waits on it); its OUT lines relayed."""
    releases = json.load(open(spec.get('releases', 'releases.json')))
    # EXEC-MCAP (the user 2026-12-15: "jalankan both"): the market caps at the example's own date, by the publisher's own
    # statement (publisher.MCAP_XSECTION_SQL: the newest value at or before the date, never a later one), so the example
    # shows market cap as the page does without looking ahead; the publication's `mcap` file is today's and is not read
    with psycopg.connect(os.environ['DATABASE_URL'], autocommit=False) as conn, conn.transaction():
        conn.execute('SET TRANSACTION READ ONLY')
        mcap = [[t, float(c), None if f is None else float(f)] for t, c, f in conn.execute(publisher.MCAP_XSECTION_SQL, {'d': as_of}).fetchall()]
    out(step='screener_mcap', as_of=as_of, stocks=len(mcap), with_free_float=sum(1 for r in mcap if r[2] is not None))
    with open('screener_spec.json', 'w') as f:
        json.dump({'as_of': as_of, 'preset': examples.SCREENER_PRESET, 'mcap': mcap,
                   'context': {'allow': examples.released_allow(releases), 'rights': []}}, f)
    proc = subprocess.run([*SCREENER_NODE, 'screener_spec.json', 'screener_out.json'], capture_output=True, text=True,
                          timeout=3600)
    for line in proc.stdout.splitlines():
        if line.startswith('OUT '):
            print(line, flush=True)
    if proc.returncode:
        # the error's own line, without anything that could carry an address (a presigned URL) or a key
        last = [x for x in proc.stderr.splitlines() if 'Error' in x and 'http' not in x and 'key' not in x.lower()]
        raise examples.ExampleError(f"the Screener's run failed: {(last[-1] if last else 'exit ' + str(proc.returncode))[:300]}")
    return {'example': json.load(open('screener_out.json')), 'releases': releases}


def shape(body):
    """A stored file's top-level keys with the length of each list or object one level down (counts only, no value)."""
    doc = json.loads(gzip.decompress(body))
    if not isinstance(doc, dict):
        return type(doc).__name__
    size = lambda v: len(v) if isinstance(v, (list, dict)) else type(v).__name__
    return {k: ({kk: size(vv) for kk, vv in v.items()} if isinstance(v, dict) and len(v) <= 12 else size(v)) for k, v in doc.items()}


def main():
    as_of = datetime.date.fromisoformat(p['as_of']).isoformat()
    tabs, write = list(p['tabs']), p.get('write') is True
    if not tabs or len(set(tabs)) != len(tabs):
        raise SystemExit('params.json: tabs must name each tab once')
    # the Screener's run reads terminal-api only: it is made before any database connection is open (it may take minutes)
    extras = {'screener': screener_extra(p.get('screener') or {}, as_of)} if 'screener' in tabs else {}
    with psycopg.connect(os.environ['DATABASE_URL'], autocommit=False) as conn:
        if 'backtest' in tabs:
            extras['backtest'] = backtest_extra(conn, p['backtest'], as_of)
        with conn.transaction():
            conn.execute('SET TRANSACTION READ ONLY')
            conn.execute("SET LOCAL statement_timeout = '5min'")
            universe = conn.execute(publisher.UNIVERSE_SQL).fetchall()
            names = {t: n for t, n, *_ in universe}
            lists = [(r[0], r[1], r[2], r[3], list(r[6] or [])) for r in conn.execute(publisher.STOCK_LISTS_SQL).fetchall()]
            out(step='read', universe=len(names), lists=len(lists))
            rows = []
            for tab in tabs:
                extra = extras.get(tab, {})
                built = examples.build(conn, tab, as_of, names, lists,
                                       stream=lambda sql, params: list(publisher.stream_rows(conn, sql, params)), **extra)
                for _, name, day, n, size, sha, body in built:
                    out(step='built', tab=tab, name=name, as_of=day, rows=n, bytes=size, sha256=sha[:16], shape=shape(body))
                for note in examples.NOTES:                   # what a builder took as given (no data value)
                    out(step='note', tab=tab, note=note)
                examples.NOTES.clear()
                rows += built
        if not write:
            out(step='dry_run', files=len(rows))
            print('VERDICT DRY_RUN_OK', flush=True)
            return
        with conn.transaction():
            conn.execute("SET LOCAL statement_timeout = '1min'")
            gone = conn.execute('DELETE FROM edge_bff.example_files WHERE tab = ANY(%s)', (tabs,)).rowcount
            with conn.cursor() as c:
                c.executemany('INSERT INTO edge_bff.example_files(tab, name, as_of, rows, bytes, sha256, body) '
                              'VALUES (%s, %s, %s, %s, %s, %s, %s)', rows)
            out(step='written', replaced=gone, files=len(rows))
        back = conn.execute('SELECT tab, name, as_of::text, rows, bytes, sha256, encode(sha256(body), \'hex\') = sha256 '
                            'FROM edge_bff.example_files WHERE tab = ANY(%s) ORDER BY tab, name', (tabs,)).fetchall()
        want = sorted((t, n, a, r, b, s, True) for t, n, a, r, b, s, _ in rows)
        same = sorted(tuple(x) for x in back) == want
        out(step='readback', files=len(back), same=same)
        print('READBACK ' + ('OK' if same else 'DIFFERENT'), flush=True)
        print('VERDICT ' + ('WRITTEN' if same else 'READBACK_FAILED'), flush=True)
        if not same:
            sys.exit(1)


if __name__ == '__main__':
    try:
        main()
    except examples.ExampleError as e:
        print('VERDICT REFUSED ' + json.dumps(str(e)), flush=True)
        sys.exit(1)
    except Exception as e:  # noqa: BLE001 - the class only: a driver error may carry connection details
        print('ERR ' + type(e).__name__, flush=True)
        sys.exit(1)
    print('JOB_DONE', flush=True)
