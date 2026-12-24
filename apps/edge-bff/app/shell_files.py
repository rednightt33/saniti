"""The shell page and its scripts, and the hints a page sends with its document (ERRORS M653, the user 2026-12-11:
"A dan B bangun").

Two mechanisms, both for every page of EDGE:

1. A file that changes only at a deploy is kept by the browser. The shell's scripts (static/<name>.js) are named in the
   page with the hash of their bytes (`/edge-app.js?v=<16 hex>`); asked with the hash the file has now, a script is
   answered `immutable` (a year), so a later load reads it from the browser's own copy. Asked with no hash or another
   one (an older page of the browser against a newer server, or the other way during a deploy), it is answered
   `no-cache` with its ETag: never the wrong bytes kept under a version's name. The page itself is `private, no-cache`
   with an ETag: one small 304 instead of its 68 KB.

2. A request whose address is known when the document is asked starts with the document, not after a script ran. A
   hint is a `<link>` in the document that will use the answer (measured in Chromium, scratchpad `hint/`: a
   `rel="preload" as="fetch"` of the same document is used by its first matching fetch, also for a `no-store` answer;
   a hint in the shell's page is not used by a frame, and a prefetched frame document is asked again):
   - the shell's page: its own scripts (they stand at the end of a 397 KB document), its session and config reads, and
     the hashed files of the page frame its address opens (`prefetch`: the browser's HTTP cache, which the frame reads);
   - a page frame's document: its page's first reads (`first_read`): the index of each page-file family the page reads
     (app/pages.py `routes`), and the fixed-address answers a page asks at its start whatever its state (UD199, the user
     2026-12-11: "Go with option B": the Backtest's catalogs, the Screener's catalog, universe, saved items and
     watchlist), each only for a session that holds every capability its route requires. The Terminal's reference lists
     were hinted too until UD601 (2026-12-24): they come with its first request now, which the shell sends
     (shared/opening-ask.ts), so four of the account's five queued requests of an opening are gone (ERRORS M1081).
     A hint is used only by a request the same in address, method and credentials, and not by a conditional one (measured
     in Chromium, scratchpad `hint2/`: a page sending its own If-None-Match makes two requests), so a first read is a plain
     GET; a page that keeps its own copy reads the answer's ETag (screener/src/api/live.ts `conditional`).

Nothing here names a page: the scripts are read from index.html, the frame's files from the frame's own built
index.html, the first reads from the routes that registered them, and the capability of each from its route's own
dependencies (`needs_of`).
"""
import hashlib
import re
from pathlib import Path

from starlette.responses import Response

SCRIPT_TAG = re.compile(r'<script src="/([a-z0-9]+(?:-[a-z0-9]+)*)\.js"></script>')
ASSET_REF = re.compile(r'(?:src|href)="(/[a-z0-9_]+-app/(?:lab/)?assets/[A-Za-z0-9._-]+\.(js|css))"')
VERSION = re.compile(r'[0-9a-f]{16}')
# where the hints go: right after the charset (it stays in the document's first bytes), else at the start of the head,
# else after the doctype
HEAD_AT = (re.compile(r'<meta charset=[^>]*>\n?', re.I), re.compile(r'<head[^>]*>\n?', re.I), re.compile(r'<!doctype[^>]*>\n?', re.I))
IMMUTABLE = 'public, max-age=31536000, immutable'
# what the shell's own scripts read first (static/edge-client.js: Edge.session, readConfig), both `credentials:
# 'same-origin'`, which a `crossorigin` preload matches
SHELL_READS = ('/api/v1/auth/config', '/api/v1/auth/session')


def fetch_hint(url):
    return f'<link rel="preload" as="fetch" crossorigin href="{url}">'


def first_read(app, tab, url):
    """Registers `url` (a path, with its query when the page sends one) as a first read of the page frame of `tab`: a GET
    the page asks as soon as its script runs, at an address it knows without any state. The frame's document hints it to
    a session that holds what its route requires (`hints`). Called beside the route, or by the page's own module."""
    reads = getattr(app.state, 'first_reads', None)
    if reads is None:
        reads = app.state.first_reads = {}
    if url not in reads.setdefault(tab, []):
        reads[tab].append(url)


def needs_of(app, url):
    """The capabilities the GET route answering `url` requires: every auth.need dependency in its dependant tree
    (principal.py tags them `edge_need`). () when no route answers it or none requires anything: no hint (fail closed).
    Kept per address; the routes do not change after start."""
    known = getattr(app.state, 'first_read_needs', None)
    if known is None:
        known = app.state.first_read_needs = {}
    if url not in known:
        from starlette.routing import Match
        path = url.split('?', 1)[0]
        needs = ()
        for route in app.routes:
            match, _ = route.matches({'type': 'http', 'path': path, 'method': 'GET', 'root_path': ''})
            if match == Match.FULL:
                found, stack = [], [getattr(route, 'dependant', None)]
                while stack:
                    dep = stack.pop()
                    if dep is None:
                        continue
                    need = getattr(dep.call, 'edge_need', None)
                    if need and need not in found:
                        found.append(need)
                    stack.extend(dep.dependencies)
                needs = tuple(found)
                break
        known[url] = needs
    return known[url]


def hints(app, tab, holder):
    """The first reads of `tab` this session may be named (a holder of every capability each one's route requires)."""
    if holder is None:
        return []
    return [url for url in getattr(app.state, 'first_reads', {}).get(tab, ())
            if (needs := needs_of(app, url)) and all(holder.can(n) for n in needs)]


def with_hints(html, hints):
    if not hints:
        return html
    at = next((m for m in (pattern.search(html) for pattern in HEAD_AT) if m), None)
    cut = at.end() if at else 0
    return html[:cut] + hints + '\n' + html[cut:]


def not_modified(request, etag, cache):
    """A 304 for a conditional request whose ETag is the current one (a proxy may have made it weak), else None."""
    asked = request.headers.get('if-none-match', '')
    if etag in [t.strip().removeprefix('W/') for t in asked.split(',')]:
        return Response(status_code=304, headers={'ETag': etag, 'Cache-Control': cache})
    return None


class ShellFiles:
    def __init__(self, static):
        self.where = static                    # a callable: the folder is read when a request comes (a test moves it)
        self.kept: dict[Path, tuple] = {}

    @property
    def static(self):
        return Path(self.where())

    def read(self, path: Path):
        """(bytes, sha256) of a file, read again only when it changed on disk; None when it is not there."""
        try:
            stat = path.stat()
        except OSError:
            return None
        stamp = (stat.st_mtime_ns, stat.st_size)
        kept = self.kept.get(path)
        if kept is None or kept[0] != stamp:
            body = path.read_bytes()
            kept = self.kept[path] = (stamp, body, hashlib.sha256(body).hexdigest())
        return kept[1], kept[2]

    def version(self, name):
        found = self.read(self.static / f'{name}.js')
        return found[1][:16] if found else None

    def script(self, request, name):
        """The answer for /<name>.js (None: no such script)."""
        found = self.read(self.static / f'{name}.js')
        if found is None:
            return None
        body, sha = found
        etag = f'"{sha[:32]}"'
        if request.query_params.get('v') == sha[:16]:
            cache = IMMUTABLE
        else:
            cache = 'no-cache'
            unchanged = not_modified(request, etag, cache)
            if unchanged is not None:
                return unchanged
        return Response(body, media_type='text/javascript', headers={'Cache-Control': cache, 'ETag': etag})

    def frame_hints(self, document: Path):
        """The hashed scripts and styles a page frame's built document names, as prefetch hints for the shell's page."""
        found = self.read(document)
        if found is None:
            return ''
        refs = dict.fromkeys(m.group(1) for m in ASSET_REF.finditer(found[0].decode('utf-8', 'replace')))
        return ''.join(f'<link rel="prefetch" href="{ref}">' for ref in refs)

    def page(self, request, frame: Path | None = None):
        """The shell's page: its scripts named by content, and the hints of mechanism 2 (`frame`: the built document of
        the page frame this address opens, given for a request that carries a session cookie)."""
        found = self.read(self.static / 'index.html')
        if found is None:
            return Response(status_code=404)
        html = found[0].decode('utf-8')
        names = []

        def named(match):
            version = self.version(match.group(1))
            if version is None:
                return match.group(0)
            names.append(f'/{match.group(1)}.js?v={version}')
            return f'<script src="{names[-1]}"></script>'
        html = SCRIPT_TAG.sub(named, html)
        hints = ''.join(f'<link rel="preload" as="script" href="{n}">' for n in names)
        hints += ''.join(fetch_hint(url) for url in SHELL_READS)
        if frame is not None:
            hints += self.frame_hints(frame)
        body = with_hints(html, hints).encode('utf-8')
        etag = f'"{hashlib.sha256(body).hexdigest()[:32]}"'
        cache = 'private, no-cache'
        return not_modified(request, etag, cache) or Response(
            body, media_type='text/html', headers={'Cache-Control': cache, 'ETag': etag})

    def frame_page(self, request, document: Path, reads=()):
        """A page frame's document with the fetch hints of its first reads (`reads`: addresses)."""
        found = self.read(document)
        if found is None:
            return None
        html = with_hints(found[0].decode('utf-8'), ''.join(fetch_hint(url) for url in reads))
        return Response(html.encode('utf-8'), media_type='text/html')
