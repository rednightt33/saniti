"""ERRORS M1160: a read the bucket cancels in passing is asked again within the request that waits for it. On 2026-12-25 five
requests answered 503 on one canceled read (the manifests of KKES, PRDL and TIFA, two logos) and four reads of state.json
left the old publication in the process. The rule itself, one text in three services: scripts/tests/test_bucket_rule.py."""
import gzip
import hashlib
import json
import logging

import pytest

from app import bucket as B
from test_state_read import manifest, state


class Answer(Exception):
    """A failed answer of the bucket, the shape botocore's ClientError has."""

    def __init__(self, code, status):
        super().__init__(code)
        self.response = {'Error': {'Code': code, 'Message': 'x'}, 'ResponseMetadata': {'HTTPStatusCode': status}}


class NoSuchKey(Answer):
    pass


CANCELED = lambda: Answer('RequestCanceled', 499)
SVG = b'<svg/>'
LOGOS = gzip.compress(json.dumps({'ticker': ['BBCA'], 'file': ['BBCA.svg'], 'sha256': [hashlib.sha256(SVG).hexdigest()]}).encode())


class S3:
    """`fails`: key -> the errors its next reads raise, in order; a body whose reading fails: ('body', error)"""
    exceptions = type('Exceptions', (), {'NoSuchKey': NoSuchKey})

    def __init__(self, objects, fails=None):
        self.objects, self.fails, self.asked = objects, fails or {}, []

    def get_object(self, Bucket, Key):
        self.asked.append(Key)
        fail = self.fails.get(Key) or []
        error = fail.pop(0) if fail else None
        if isinstance(error, Exception):
            raise error
        if Key not in self.objects:
            raise NoSuchKey('NoSuchKey', 404)
        body = self.objects[Key]

        def read():
            if error:
                raise error[1]
            return body
        return {'Body': type('Body', (), {'read': staticmethod(read)})}

    def head_object(self, Bucket, Key):
        return {'ContentLength': len(self.get_object(Bucket, Key)['Body'].read())}


@pytest.fixture
def shelf(monkeypatch):
    slept, clock = [], [1000.0]

    def sleep(s):
        slept.append(s)
        clock[0] += s
    monkeypatch.setattr(B.time, 'sleep', sleep)
    monkeypatch.setattr(B.time, 'monotonic', lambda: clock[0])

    def make(fails):
        b = object.__new__(B.Bucket)
        b.name, b.prefix, b.cache_seconds, b._cache, b._version, b._checked, b._state = 'x', 'v1', 60, {}, None, None, None
        b._bodies = B.Bodies(B.BODY_CACHE_BYTES)
        b.s3 = S3({'v1/state.json': state('run-1'), 'v1/manifest/BBCA.json': manifest(1), 'v1/ref/logos.json.gz': LOGOS,
                   'v1/logo/BBCA.svg': SVG, 'v1/price/x': b'12345'}, fails)
        return b
    make.slept, make.clock = slept, clock
    return make


@pytest.mark.parametrize('key, ask, want', [
    ('v1/state.json', lambda b: b.publication(), 'run-1'),
    ('v1/manifest/BBCA.json', lambda b: b.manifest('BBCA')['ticker'], 'BBCA'),
    ('v1/ref/logos.json.gz', lambda b: b.logo('BBCA')[0], SVG),
    ('v1/logo/BBCA.svg', lambda b: b.logo('BBCA')[0], SVG),
    ('v1/price/x', lambda b: b.read('v1/price/x'), b'12345'),
    ('v1/price/x', lambda b: b.head('v1/price/x'), 5)])
@pytest.mark.parametrize('how', ['canceled', 'body', 'unlisted'])
def test_every_read_is_asked_again(shelf, caplog, key, ask, want, how):
    error = {'canceled': CANCELED(), 'body': ('body', ConnectionResetError('cut')), 'unlisted': Answer('ACodeNobodyHasSeenYet', 500)}[how]
    b = shelf({key: [error]})
    with caplog.at_level(logging.WARNING, logger='terminal-api'):
        assert ask(b) == want
    assert b.s3.asked.count(key) == 2 and shelf.slept == [B.RETRY_DELAYS[0]]
    (line,) = [json.loads(r.getMessage()) for r in caplog.records]
    assert line['event'] == 'bucket_retry' and set(line) == {'event', 'error', 'code', 'status', 'wait_s'}, 'no key and no text of the answer'
    if how == 'canceled':
        assert (line['code'], line['status']) == ('RequestCanceled', 499)


def test_a_missing_object_is_none_at_once_and_a_refusal_is_not_asked_again(shelf):
    b = shelf({'v1/manifest/BBCA.json': [Answer('AccessDenied', 403)]})
    assert b.manifest('NONE') is None and b.read('v1/price/none') is None and shelf.slept == []
    with pytest.raises(Answer):
        b.manifest('BBCA')
    assert shelf.slept == [] and 'BBCA' not in b._cache, 'a refused read is never kept as "no such stock"'
    assert b.manifest('BBCA')['ticker'] == 'BBCA'


def test_an_outage_is_given_up_after_the_delays_and_nothing_wrong_is_kept(shelf):
    n = len(B.RETRY_DELAYS)
    b = shelf({'v1/manifest/BBCA.json': [CANCELED() for _ in range(n + 1)]})
    with pytest.raises(Answer):
        b.manifest('BBCA')
    assert shelf.slept == list(B.RETRY_DELAYS) and 'BBCA' not in b._cache
    assert b.manifest('BBCA')['ticker'] == 'BBCA', 'the next request reads it'


def test_a_slow_failure_is_not_asked_again_past_the_time_a_reader_waits(shelf):
    """botocore has asked a hung read three times by itself: asking four times more would hold the request for minutes"""
    b = shelf({})
    hung = type('ReadTimeoutError', (type('HTTPClientError', (Exception,), {}),), {})

    def slow(Bucket, Key):
        b.s3.asked.append(Key)
        shelf.clock[0] += 60
        raise hung('hung')
    b._checked = shelf.clock[0] + 1e9                          # the state is not read here
    b.s3.get_object = slow
    with pytest.raises(hung):
        b.manifest('BBCA')
    assert b.s3.asked == ['v1/manifest/BBCA.json'] and shelf.slept == []
    assert sum(B.RETRY_DELAYS) < B.RETRY_WITHIN < 30, 'edge-bff waits 30 s for an answer'
