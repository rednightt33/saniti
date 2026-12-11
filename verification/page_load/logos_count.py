"""How often terminal-api reads the bucket for the Radar's 102 logos when three visitors (three browsers, each with an
empty cache) open the page one after another. Run from apps/terminal-api of each checkout."""
import gzip, hashlib, io, json, sys
sys.path.insert(0, '.')
from app import bucket as bucket_mod
logos = {f'T{i:03d}': b'\x89PNG' + bytes([i]) * 5000 for i in range(102)}
doc = {'ticker': list(logos), 'file': [f'{t}.png' for t in logos], 'sha256': [hashlib.sha256(b).hexdigest() for b in logos.values()]}
files = {'v1/ref/logos.json.gz': gzip.compress(json.dumps(doc).encode()), **{f'v1/logo/{t}.png': b for t, b in logos.items()}}
reads = []
class S3:
    class exceptions:
        NoSuchKey = KeyError
    def get_object(self, Bucket, Key):
        reads.append(Key)
        if Key.endswith('state.json'):
            return {'Body': io.BytesIO(json.dumps({'finished_at': 'run-1'}).encode())}
        return {'Body': io.BytesIO(files[Key])}
b = object.__new__(bucket_mod.Bucket)
b.name, b.s3, b.cache_seconds, b._cache, b._version, b._checked = 'x', S3(), 60, {}, None, None
if hasattr(bucket_mod, 'Bodies'):
    b._bodies = bucket_mod.Bodies(bucket_mod.BODY_CACHE_BYTES)
out = []
for visitor in (1, 2, 3):
    n = len([k for k in reads if k.startswith('v1/logo/')])
    for t in logos:
        assert b.logo(t)[0] == logos[t]
    out.append(len([k for k in reads if k.startswith('v1/logo/')]) - n)
print('bucket reads of logo images per visitor:', out)
