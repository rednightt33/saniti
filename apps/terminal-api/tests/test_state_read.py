"""ERRORS M661 (EXEC-WAKE-FIXES, the user 2026-12-13): a state.json read that fails is logged and tried again within
STATE_RETRY_SECONDS, not kept silently for manifest_cache_seconds; /manifest names the publication its process holds."""
import io
import json
import logging
import threading
import time

from app import bucket as bucket_mod


def make(answers, reads):
    class S3:
        class exceptions:
            NoSuchKey = KeyError

        def get_object(self, Bucket, Key):
            reads.append(Key)
            a = answers[Key]
            if isinstance(a, Exception):
                raise a
            return {'Body': io.BytesIO(a)}
    b = object.__new__(bucket_mod.Bucket)
    b.name, b.s3, b.cache_seconds, b._cache, b._version, b._checked, b._state = 'x', S3(), 60, {}, None, None, None
    b._bodies = bucket_mod.Bodies(bucket_mod.BODY_CACHE_BYTES)
    return b


def state(run):
    return json.dumps({'finished_at': run}).encode()


def manifest(rows):
    return json.dumps({'ticker': 'BBCA', 'datasets': {'price': {'rows': rows}}}).encode()


class Timeout(Exception):
    pass


def test_a_failed_state_read_is_logged_and_retried_within_seconds(monkeypatch, caplog):
    answers = {'v1/state.json': state('run-1'), 'v1/manifest/BBCA.json': manifest(1)}
    reads = []
    b = make(answers, reads)
    clock = [1000.0]
    monkeypatch.setattr(bucket_mod.time, 'monotonic', lambda: clock[0])
    assert b.publication() == 'run-1' and b.manifest('BBCA')['datasets']['price']['rows'] == 1
    # the publisher finishes run-2; this process's next read (61 s later) fails: it keeps run-1 and says so
    answers.update({'v1/state.json': Timeout('408'), 'v1/manifest/BBCA.json': manifest(2)})
    clock[0] += 61
    with caplog.at_level(logging.WARNING, logger='terminal-api'):
        assert b.publication() == 'run-1'
    line = json.loads(caplog.records[-1].getMessage())
    assert line == {'event': 'state_read_failed', 'error': 'Timeout', 'kept_finished_at': 'run-1',
                    'retry_in_s': bucket_mod.STATE_RETRY_SECONDS}
    # within the retry wait nothing is read again
    n = reads.count('v1/state.json')
    clock[0] += bucket_mod.STATE_RETRY_SECONDS - 1
    assert b.publication() == 'run-1' and reads.count('v1/state.json') == n
    # after it (not after 60 s) the state is read again; run-2 clears the manifests cached under run-1
    answers['v1/state.json'] = state('run-2')
    clock[0] += 1
    assert b.publication() == 'run-2'
    assert b.manifest('BBCA')['datasets']['price']['rows'] == 2


def test_a_state_that_is_not_an_object_is_a_failed_read(monkeypatch, caplog):
    answers = {'v1/state.json': b'[1, 2]'}
    b = make(answers, [])
    monkeypatch.setattr(bucket_mod.time, 'monotonic', lambda: 1000.0)
    with caplog.at_level(logging.WARNING, logger='terminal-api'):
        assert b.publication() is None and b.state() is None
    assert json.loads(caplog.records[-1].getMessage())['event'] == 'state_read_failed'


# ---- ERRORS M1170: the state is read in the background ------------------------------------------------------------------
def kept(answers, reads):
    b = make(answers, reads)
    b.prefix = 'v1'
    return b


def until(test, seconds=5):
    for _ in range(int(seconds * 200)):
        if test():
            return True
        time.sleep(0.005)
    return False


def test_a_kept_shelf_reads_its_state_in_the_background_and_no_request_does(monkeypatch):
    """However long nobody asked, a request finds the state there; the next publication comes without a request."""
    answers = {'v1/state.json': state('run-1'), 'v1/manifest/BBCA.json': manifest(1)}
    reads = []
    b = kept(answers, reads)
    b.cache_seconds = 0.02
    end = b.keep()
    try:
        assert until(lambda: b._version == 'run-1')
        b.cache_seconds = 60                                         # what a request is held to: it does not read below
        me, asked, real = threading.get_ident(), [], b._read_state
        monkeypatch.setattr(b, '_read_state', lambda: (asked.append(threading.get_ident()), real())[1])
        assert b.publication() == 'run-1' and b.state()['finished_at'] == 'run-1' and b.manifest('BBCA')['datasets']['price']['rows'] == 1
        assert me not in asked
    finally:
        end()


def test_a_kept_shelf_follows_the_publisher_and_a_failed_read_stops_nothing(caplog):
    answers = {'v1/state.json': state('run-1'), 'v1/manifest/BBCA.json': manifest(1)}
    b = kept(answers, [])
    b.cache_seconds = 0.02
    monkey = bucket_mod.STATE_RETRY_SECONDS
    bucket_mod.STATE_RETRY_SECONDS = 0.02
    end = b.keep()
    try:
        assert until(lambda: b._version == 'run-1') and b.manifest('BBCA')['datasets']['price']['rows'] == 1
        answers['v1/state.json'] = Timeout('408')
        assert until(lambda: any('state_read_failed' in r.getMessage() for r in caplog.records)) and b._version == 'run-1'
        answers.update({'v1/state.json': state('run-2'), 'v1/manifest/BBCA.json': manifest(2)})
        assert until(lambda: b._version == 'run-2') and b.manifest('BBCA')['datasets']['price']['rows'] == 2
    finally:
        end()
        bucket_mod.STATE_RETRY_SECONDS = monkey
    assert b._keeper is None


def test_a_request_reads_the_state_itself_when_the_thread_is_gone(monkeypatch):
    reads = []
    b = kept({'v1/state.json': state('run-1')}, reads)
    clock = [1000.0]
    monkeypatch.setattr(bucket_mod.time, 'monotonic', lambda: clock[0])
    b._keeper = object()
    assert b.publication() == 'run-1' and len(reads) == 1            # nothing read yet: this request does
    clock[0] += 60 * bucket_mod.KEPT_ROUNDS - 1
    assert b.publication() == 'run-1' and len(reads) == 1
    clock[0] += 1
    assert b.publication() == 'run-1' and len(reads) == 2


def test_a_manifest_read_while_the_publication_changes_does_not_stay_under_the_new_one():
    """The read began under run-1 and ends after run-2 was taken: run-2's own is read at the next ask."""
    answers = {'v1/state.json': state('run-1'), 'v1/manifest/BBCA.json': manifest(1)}
    b = kept(answers, [])
    assert b.publication() == 'run-1'
    real = b._get

    def slow(key):
        body = real(key)
        if key.endswith('BBCA.json') and b._version == 'run-1':
            answers.update({'v1/state.json': state('run-2'), 'v1/manifest/BBCA.json': manifest(2)})
            b._read_state()
        return body
    b._get = slow
    assert b.manifest('BBCA')['datasets']['price']['rows'] == 1 and b.manifest('BBCA')['datasets']['price']['rows'] == 2


def test_the_service_keeps_every_shelf(monkeypatch):
    from fastapi.testclient import TestClient

    from app.main import create_app
    from test_api import SETTINGS
    from test_phase3c import OwnerStore

    class Shelf:
        def __init__(self): self.log = []
        def keep(self): self.log.append('kept'); return lambda: self.log.append('ended')
        def state(self): return None
    a, b = Shelf(), Shelf()
    with TestClient(create_app(SETTINGS, OwnerStore(), a, b)):
        assert (a.log, b.log) == (['kept'], ['kept'])
    assert (a.log, b.log) == (['kept', 'ended'], ['kept', 'ended'])


# ---- UD718, ERRORS M1173: a publication's manifests are read ahead ------------------------------------------------------
def shelf_with(files, reads, pages=1000):
    """A shelf whose bucket also lists (`files`: {key: bytes}); an object's ETag is of its bytes."""
    import hashlib
    b = kept(files, reads)

    def list_objects_v2(Bucket, Prefix='', ContinuationToken=None):
        reads.append(f'list {Prefix}')
        keys = sorted(k for k in files if k.startswith(Prefix))
        at = int(ContinuationToken or 0)
        out = {'Contents': [{'Key': k, 'ETag': hashlib.md5(files[k]).hexdigest() if isinstance(files[k], bytes) else 'x'} for k in keys[at:at + pages]],
               'IsTruncated': at + pages < len(keys)}
        if out['IsTruncated']:
            out['NextContinuationToken'] = str(at + pages)
        return out
    b.s3.list_objects_v2 = list_objects_v2
    b.cache_seconds = 0.02
    return b


def test_a_ticker_opened_first_after_a_publication_waits_for_no_read(caplog):
    """Every manifest of the shelf, over the listing's pages, whatever its class; a request finds it here."""
    codes = ['BBCA', 'ANTM', 'IHSG', 'ID10Y'] + [f'CRYPTO/C{n}' for n in range(9)]
    files = {'v1/state.json': state('run-1'), 'v1/manifest/note.txt': b'x', **{f'v1/manifest/{c}.json': manifest(1) for c in codes}}
    reads = []
    b = shelf_with(files, reads, pages=5)
    with caplog.at_level(logging.INFO, logger='uvicorn.error'):
        end = b.keep()
        try:
            assert until(lambda: len(b._ahead[1]) == len(codes))
            assert until(lambda: any('manifests_ahead' in r.getMessage() for r in caplog.records))
            read = [r for r in reads if 'manifest/' in r and not r.startswith('list')]
            assert sorted(read) == sorted(f'v1/manifest/{c}.json' for c in codes)            # each once, nothing else
            assert b.manifest('BBCA')['datasets']['price']['rows'] == 1 and b.manifest('CRYPTO:C3') is not None
            assert len([r for r in reads if 'manifest/' in r and not r.startswith('list')]) == len(codes)
        finally:
            end()
    line = json.loads([r.getMessage() for r in caplog.records if 'manifests_ahead' in r.getMessage()][0])
    assert (line['read'], line['kept'], line['failed']) == (len(codes), 0, 0)


def test_the_next_publication_reads_only_what_changed_the_lately_asked_first(monkeypatch):
    monkeypatch.setattr(bucket_mod, 'AHEAD_THREADS', 1)            # one at a time: the order is seen
    codes = [f'T{n:03d}' for n in range(40)]
    files = {'v1/state.json': state('run-1'), **{f'v1/manifest/{c}.json': manifest(1) for c in codes}}
    reads = []
    b = shelf_with(files, reads)
    end = b.keep()
    try:
        assert until(lambda: len(b._ahead[1]) == 40)
        assert b.manifest('T030') and b.manifest('T020')
        del reads[:]
        changed = codes[10:]
        files.update({f'v1/manifest/{c}.json': manifest(2) for c in changed})
        files['v1/state.json'] = state('run-2')                    # the publisher writes the state last
        assert until(lambda: b._ahead[0] == 'run-2' and len(b._ahead[1]) == 40)
        read = [r for r in reads if 'manifest/' in r and not r.startswith('list')]
        assert sorted(read) == sorted(f'v1/manifest/{c}.json' for c in changed)
        assert read[:2] == ['v1/manifest/T020.json', 'v1/manifest/T030.json']
        assert b.manifest('T020')['datasets']['price']['rows'] == 2 and b.manifest('T001')['datasets']['price']['rows'] == 1
    finally:
        end()


def test_what_was_read_ahead_is_never_served_under_another_publication():
    """Between the state's change and the new listing a request reads the bucket itself, as before."""
    files = {'v1/state.json': state('run-1'), 'v1/manifest/BBCA.json': manifest(2)}
    b = shelf_with(files, [])
    b._read_state()
    b._ahead = ('run-0', {'v1/manifest/BBCA.json': ('etag', manifest(1))})
    assert b.manifest('BBCA')['datasets']['price']['rows'] == 2


def test_a_listing_or_a_manifest_that_cannot_be_read_ahead_costs_only_the_wait(caplog, monkeypatch):
    monkeypatch.setattr(bucket_mod, 'RETRY_DELAYS', ())
    files = {'v1/state.json': state('run-1'), 'v1/manifest/BBCA.json': Timeout('408'), 'v1/manifest/ANTM.json': manifest(1)}
    b = shelf_with(files, [])
    works = b.s3.list_objects_v2
    b.s3.list_objects_v2 = lambda **kw: (_ for _ in ()).throw(Timeout('408'))
    end = b.keep()
    try:
        assert until(lambda: any('manifests_ahead_failed' in r.getMessage() for r in caplog.records))
        assert b.manifest('ANTM')['datasets']['price']['rows'] == 1            # read by its request
        b.s3.list_objects_v2 = works                                         # the next round lists again
        assert until(lambda: 'v1/manifest/ANTM.json' in b._ahead[1])
        files['v1/manifest/BBCA.json'] = manifest(3)
        assert b.manifest('BBCA')['datasets']['price']['rows'] == 3
    finally:
        end()
