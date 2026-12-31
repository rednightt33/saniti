"""unpack.py <log of snapshot.py> <file.json>: the pieces put together again."""
import base64, gzip, re, sys
p = dict(re.findall(r'P(\d{5}) ([A-Za-z0-9+/=]+)', open(sys.argv[1]).read())); n = len(p)
missing = [i for i in range(n) if f'{i:05d}' not in p]
raw = gzip.decompress(base64.b64decode(''.join(p[k] for k in sorted(p)))) if not missing else sys.exit(f'missing {missing[:9]}')
open(sys.argv[2], 'wb').write(raw); print(n, 'pieces', len(raw), 'bytes')
