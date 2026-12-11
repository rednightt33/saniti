"""ERRORS M653 (the user 2026-12-11: "A dan B bangun"): terminal-api keeps a logo's bytes by their sha256, so the
bucket (another region) is read once per content, not on every request."""
import gzip
import hashlib
import io
import json

from app import bucket as bucket_mod


def make(files, reads):
    class S3:
        class exceptions:
            NoSuchKey = KeyError

        def get_object(self, Bucket, Key):
            reads.append(Key)
            if Key.endswith('state.json'):
                return {'Body': io.BytesIO(json.dumps({'finished_at': files['#run']}).encode())}
            return {'Body': io.BytesIO(files[Key])}
    b = object.__new__(bucket_mod.Bucket)
    b.name, b.s3, b.cache_seconds, b._cache, b._version, b._checked = 'x', S3(), 60, {}, None, None
    b._bodies = bucket_mod.Bodies(bucket_mod.BODY_CACHE_BYTES)
    return b


def index(logos):
    doc = {'ticker': list(logos), 'file': [f'{t}.png' for t in logos], 'sha256': [hashlib.sha256(b).hexdigest() for b in logos.values()]}
    return gzip.compress(json.dumps(doc).encode())


def test_a_logo_is_read_from_the_bucket_once_per_content(monkeypatch):
    logos = {'BBCA': b'\x89PNG-bbca', 'BBRI': b'\x89PNG-bbri'}
    files = {'#run': 'run-1', 'v1/ref/logos.json.gz': index(logos), 'v1/logo/BBCA.png': logos['BBCA'], 'v1/logo/BBRI.png': logos['BBRI']}
    reads = []
    b = make(files, reads)
    clock = [1000.0]
    monkeypatch.setattr(bucket_mod.time, 'monotonic', lambda: clock[0])
    sha = hashlib.sha256(logos['BBCA']).hexdigest()
    for _ in range(3):
        assert b.logo('BBCA') == (logos['BBCA'], 'image/png', sha)
    assert b.logo('BBRI')[0] == logos['BBRI'] and b.logo('NONE') is None
    assert reads.count('v1/logo/BBCA.png') == 1 and reads.count('v1/logo/BBRI.png') == 1
    # a new publication with the same image: the index is read again, the image is not
    clock[0] += 61; files['#run'] = 'run-2'
    assert b.logo('BBCA')[0] == logos['BBCA'] and reads.count('v1/ref/logos.json.gz') == 2 and reads.count('v1/logo/BBCA.png') == 1
    # a new image: another sha256, read once more
    logos['BBCA'] = b'\x89PNG-bbca-new'
    files.update({'v1/ref/logos.json.gz': index(logos), 'v1/logo/BBCA.png': logos['BBCA']})
    clock[0] += 61; files['#run'] = 'run-3'
    assert b.logo('BBCA') == (logos['BBCA'], 'image/png', hashlib.sha256(logos['BBCA']).hexdigest())
    assert b.logo('BBCA')[0] == logos['BBCA'] and reads.count('v1/logo/BBCA.png') == 2


def test_bytes_that_are_not_the_indexs_sha256_are_served_but_never_kept(monkeypatch):
    logos = {'BBCA': b'\x89PNG-old'}
    files = {'#run': 'run-1', 'v1/ref/logos.json.gz': index(logos), 'v1/logo/BBCA.png': b'\x89PNG-uploaded-after-the-index'}
    reads = []
    b = make(files, reads)
    monkeypatch.setattr(bucket_mod.time, 'monotonic', lambda: 1000.0)
    assert b.logo('BBCA')[0] == b'\x89PNG-uploaded-after-the-index' and b.logo('BBCA')[0] == b'\x89PNG-uploaded-after-the-index'
    assert reads.count('v1/logo/BBCA.png') == 2 and b._bodies.kept == {}


def test_the_kept_bytes_stay_under_their_limit_and_drop_the_least_recently_used():
    kept = bucket_mod.Bodies(10)
    kept.put('a', b'1234'); kept.put('b', b'5678')
    assert kept.get('a') == b'1234'                    # 'a' is now the newest
    kept.put('c', b'90ab')                             # 12 bytes: the least recently used ('b') goes
    assert kept.get('b') is None and kept.get('a') == b'1234' and kept.get('c') == b'90ab' and kept.size == 8
    kept.put('big', b'x' * 11)                         # larger than the limit: never kept
    assert kept.get('big') is None and kept.size == 8
    kept.put('a', b'12'); assert kept.size == 6        # replaced, counted once
