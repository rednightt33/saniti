"""UD234 (the user 2026-12-14: "2 ya"; ERRORS M653 seen again): edge-bff fills each page family's file cache once after a
start, as the site's owner, so the first visitor after a deploy does not wait for the bucket in another region per file.
These tests drive PageFiles.warm and warm_all with a stand-in of terminal-api's index and grants."""
import asyncio
import hashlib
import json
import types

from app import pages

OWNER = types.SimpleNamespace(capabilities=['*'], grants={}, owner_key='owner', guest=False)   # holds '*'


class FakeResponse:
    def __init__(self, status, data):
        self.status_code, self._data, self.headers = status, data, {}

    def json(self):
        return self._data


def family_with(files, monkeypatch, refuse=False):
    """A PageFiles whose terminal-api answers the index of `files` ({name: bytes}) and grants by name; `calls` keeps
    the grants asked."""
    pf = pages.PageFiles(types.SimpleNamespace(terminal_url='http://t'), 'radar', None, 'Radar', 'radar-*')
    index = {n: {'sha256': hashlib.sha256(b).hexdigest(), 'bytes': len(b), 'as_of': f'2026-12-{10 + i:02d}'}
             for i, (n, b) in enumerate(files.items())}
    calls = []

    async def terminal(sent, method, path, body=None):
        if method == 'GET':
            return FakeResponse(200, {'files': index})
        names = json.loads(body)['names']
        calls.append(names)
        if refuse:
            return FakeResponse(429, {'error': {'code': 'LIMIT_REACHED'}})
        return FakeResponse(200, {'files': [{'name': n, 'url': f'u:{n}', **index[n]} for n in names]})

    async def fetch(url, size):
        return files[url[2:]]

    monkeypatch.setattr(pf, 'terminal', terminal)
    monkeypatch.setattr(pf, 'fetch', fetch)
    return pf, index, calls


def test_warm_keeps_every_file_checked_by_sha256_in_grants_of_at_most_16_names(monkeypatch):
    files = {f'radar-board-2026-12-{d:02d}': bytes([d]) * 100 for d in range(1, 21)}
    pf, index, calls = family_with(files, monkeypatch)
    kept, size = asyncio.run(pf.warm(OWNER, {}))
    assert kept == 20 and size == 2000
    assert set(pf.bodies) == {f['sha256'] for f in index.values()}
    assert [len(c) for c in calls] == [16, 4]                      # terminal-api's MAX_XSECTION_NAMES per grant
    # newest first: the first grant holds the newest as_of
    assert calls[0][0] == max(index, key=lambda n: index[n]['as_of'])
    pages.INSTANCES.remove(pf)


def test_warm_skips_a_damaged_body_and_stops_at_the_cache_share(monkeypatch):
    big = bytes(int(pages.WARM_SHARE * pages.CACHE_BYTES) - 100)
    # as_of grows with the order: radar-board-old (oldest) no longer fits once the two newer ones are kept
    files = {'radar-board-old': b'o' * 200, 'radar-days': big, 'radar-meta': b'm' * 50}
    pf, index, calls = family_with(files, monkeypatch)
    async def fetch(url, size):                                    # the meta comes back damaged
        return b'other' if url == 'u:radar-meta' else files[url[2:]]
    monkeypatch.setattr(pf, 'fetch', fetch)
    kept, size = asyncio.run(pf.warm(OWNER, {}))
    assert kept == 1 and set(pf.bodies) == {index['radar-days']['sha256']}
    assert [n for c in calls for n in c] == ['radar-meta', 'radar-days']   # the oldest left: past the share
    pages.INSTANCES.remove(pf)


def test_a_refused_grant_stops_the_family_and_raises_nothing(monkeypatch):
    pf, _, calls = family_with({'radar-meta': b'x'}, monkeypatch, refuse=True)
    assert asyncio.run(pf.warm(OWNER, {})) == (0, 0) and len(calls) == 1 and not pf.bodies
    pages.INSTANCES.remove(pf)


def test_warm_all_warms_nothing_for_a_principal_without_every_capability(monkeypatch):
    pf, _, calls = family_with({'radar-meta': b'x'}, monkeypatch)
    plain = types.SimpleNamespace(capabilities=['radar.view'], grants={})
    asyncio.run(pages.warm_all(types.SimpleNamespace(terminal_url='http://t'), plain))
    asyncio.run(pages.warm_all(types.SimpleNamespace(terminal_url='http://t'), None))
    assert not calls and not pf.bodies
    pages.INSTANCES.remove(pf)
