"""ERRORS M661 (EXEC-WAKE-FIXES, the user 2026-12-13): a state.json read that fails is logged and tried again within
STATE_RETRY_SECONDS, not kept silently for manifest_cache_seconds; /manifest names the publication its process holds."""
import io
import json
import logging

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
