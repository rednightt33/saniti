"""The whole Corporate Actions file (its JSON, read from a site) and its two parts as the publisher writes them
(publisher.py: compact JSON, gzip level 9), into <out>/files/whole and <out>/files/parts. Real market data: <out> is a
folder outside Git."""
import gzip
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'apps', 'terminal-publisher'))
import corp_actions as ca  # noqa: E402

WHOLE, OUT = sys.argv[1], sys.argv[2]
doc = json.load(open(WHOLE))


def gz(d):
    return gzip.compress(json.dumps(d, separators=(',', ':'), allow_nan=False).encode(), compresslevel=9, mtime=0)


recent, older = ca.parts(doc)
for kind, files in {'whole': {ca.FILE: doc}, 'parts': {ca.FILE: doc, ca.RECENT: recent, ca.OLDER: older}}.items():
    os.makedirs(f'{OUT}/files/{kind}', exist_ok=True)
    for name, d in files.items():
        b = gz(d)
        open(f'{OUT}/files/{kind}/{name}.gz', 'wb').write(b)
        print(kind, name, 'gzip', len(b), 'json', len(gzip.decompress(b)))
print('part', recent['part'])
