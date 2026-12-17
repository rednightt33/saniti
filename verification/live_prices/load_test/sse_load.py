#!/usr/bin/env python3
"""EXEC-IDX-REDIS-PILOT tahap 2 (approved 2026-12-10: "uji beban 1.000 koneksi di Railway (batas 15 menit dan ±6.000
koneksi per domain)"); the way of SY15 A (the user 2026-12-16: "Opsi A"): one test account whose terminal.live_streams
is raised by an audited, temporary override opens N streams of /api/v1/live/bars at once through the site's public
domain, holds them, and reports what came back.

Runs as a job on Railway (scripts/onboarding/run_job.sh), so the connections cross Railway's edge as a visitor's do.
Standard library only (the runner image has psycopg alone). Reads from the environment, never printing them:
    LOADTEST_ORIGIN    https://app.edgefinance.id
    LOADTEST_LOGIN     the test account's login
    LOADTEST_PASSWORD  its password (a Railway reference for the run, removed afterwards)
and from params.json: {"streams": 1000, "hold_s": 300, "open_per_s": 50, "ticker": "BBCA", "tf": "D"}.

Prints one OUT line per phase and a VERDICT: opened (status 200 and a snapshot), refused (by status and code), the
first snapshot's time (p50, p95, max), pings and bars received while held, connections that ended early (and why).
Never prints a cookie, a token or the password.
"""
import asyncio
import json
import os
import ssl
import statistics
import time
import urllib.parse
import urllib.request

SNAPSHOT, PING, BARS, END = 'snapshot', 'ping', 'bars', 'end'


def sign_in(origin, login, password):
    """(the session cookie header, the CSRF token) of a sign-in; raises with the status and code only."""
    body = json.dumps({'login': login, 'password': password}).encode()
    request = urllib.request.Request(f'{origin}/api/v1/auth/sign-in', data=body, method='POST',
                                     headers={'Content-Type': 'application/json', 'Origin': origin})
    try:
        with urllib.request.urlopen(request, timeout=30) as r:
            cookies = [h.split(';', 1)[0] for k, h in r.headers.items() if k.lower() == 'set-cookie']
            return '; '.join(cookies), json.load(r).get('csrf_token')
    except urllib.error.HTTPError as e:
        try:
            code = json.load(e).get('error', {}).get('code')
        except Exception:                                 # noqa: BLE001 - the status alone then
            code = None
        raise SystemExit(f'ERR sign-in refused: {e.code} {code}') from None


def events(buffer):
    """(the complete SSE events of `buffer` as (event, data), the rest)."""
    out = []
    while '\n\n' in buffer:
        block, buffer = buffer.split('\n\n', 1)
        name, data = 'message', []
        for line in block.split('\n'):
            if line.startswith('event:'):
                name = line[6:].strip()
            elif line.startswith('data:'):
                data.append(line[5:].strip())
        out.append((name, '\n'.join(data)))
    return out, buffer


async def stream(number, host, path, cookie, hold_s, tally, context):
    started = time.monotonic()
    try:
        reader, writer = await asyncio.wait_for(
            asyncio.open_connection(host, 443, ssl=context, server_hostname=host), 30)
    except Exception as e:                                # noqa: BLE001
        tally['connect_failed'][type(e).__name__] = tally['connect_failed'].get(type(e).__name__, 0) + 1
        return
    try:
        writer.write((f'GET {path} HTTP/1.1\r\nHost: {host}\r\nCookie: {cookie}\r\nAccept: text/event-stream\r\n'
                      f'Cache-Control: no-store\r\nConnection: keep-alive\r\n\r\n').encode())
        await writer.drain()
        head = await asyncio.wait_for(reader.readuntil(b'\r\n\r\n'), 30)
        status = int(head.split(b' ', 2)[1])
        if status != 200:
            body = (await asyncio.wait_for(reader.read(2048), 10)).decode('utf-8', 'replace')
            code = body.split('"code":"', 1)[1].split('"', 1)[0] if '"code":"' in body else ''
            key = f'{status} {code}'.strip()
            tally['refused'][key] = tally['refused'].get(key, 0) + 1
            return
        chunked = b'chunked' in head.lower()
        buffer, first = '', None
        until = started + hold_s
        while time.monotonic() < until:
            try:
                raw = await asyncio.wait_for(reader.read(65536), max(1, until - time.monotonic()))
            except asyncio.TimeoutError:
                break
            if not raw:
                tally['ended_early']['closed'] = tally['ended_early'].get('closed', 0) + 1
                return
            text = raw.decode('utf-8', 'replace')
            if chunked:                                   # chunk sizes are lines of hex digits: dropped
                text = '\n'.join(line for line in text.replace('\r\n', '\n').split('\n')
                                 if not (line and all(c in '0123456789abcdefABCDEF' for c in line)))
            got, buffer = events(buffer + text)
            for name, _ in got:
                if name == SNAPSHOT and first is None:
                    first = time.monotonic() - started
                    tally['opened'] += 1
                    tally['first_s'].append(first)
                elif name == PING:
                    tally['pings'] += 1
                elif name == BARS:
                    tally['bars'] += 1
                elif name == END:
                    tally['ended_early']['end_event'] = tally['ended_early'].get('end_event', 0) + 1
                    return
        if first is None:
            tally['no_snapshot'] += 1
        else:
            tally['held'] += 1
    except Exception as e:                                # noqa: BLE001
        tally['errors'][type(e).__name__] = tally['errors'].get(type(e).__name__, 0) + 1
    finally:
        writer.close()


async def run(params, origin, cookie):
    host = urllib.parse.urlsplit(origin).hostname
    path = f"/api/v1/live/bars?tf={params.get('tf', 'D')}&tickers={params.get('ticker', 'BBCA')}"
    tally = {'opened': 0, 'held': 0, 'no_snapshot': 0, 'pings': 0, 'bars': 0, 'first_s': [], 'refused': {},
             'connect_failed': {}, 'ended_early': {}, 'errors': {}}
    context = ssl.create_default_context()
    n, hold, rate = int(params.get('streams', 1000)), int(params.get('hold_s', 300)), int(params.get('open_per_s', 50))
    tasks = []
    for k in range(n):
        tasks.append(asyncio.create_task(stream(k, host, path, cookie, hold, tally, context)))
        if (k + 1) % rate == 0:
            await asyncio.sleep(1)
            print('OUT ' + json.dumps({'phase': 'opening', 'started': k + 1, 'opened': tally['opened']}), flush=True)
    await asyncio.gather(*tasks)
    first = sorted(tally.pop('first_s'))
    pct = (lambda q: round(first[min(len(first) - 1, int(q * len(first)))], 3)) if first else (lambda q: None)
    report = {**tally, 'asked': n, 'hold_s': hold, 'first_snapshot_s': {
        'p50': round(statistics.median(first), 3) if first else None, 'p95': pct(0.95), 'max': pct(1.0)}}
    print('OUT ' + json.dumps({'phase': 'done', **report}), flush=True)
    ok = tally['opened'] == n and not tally['refused'] and not tally['errors'] and not tally['ended_early']
    print('VERDICT ' + ('OK' if ok else 'FAILED'), flush=True)
    return 0 if ok else 1


def main():
    params = json.load(open('params.json')) if os.path.exists('params.json') else {}
    origin = os.environ['LOADTEST_ORIGIN'].rstrip('/')
    cookie, _ = sign_in(origin, os.environ['LOADTEST_LOGIN'], os.environ['LOADTEST_PASSWORD'])
    print('OUT ' + json.dumps({'phase': 'signed_in', 'cookies': cookie.count('=')}), flush=True)
    raise SystemExit(asyncio.run(run(params, origin, cookie)))


if __name__ == '__main__':
    main()
