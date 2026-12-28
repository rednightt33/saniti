"""ERRORS M605 (EXEC-PG-MEMORY-SCRIPT, UD144; the user 2026-12-06: "Temuan sampingan (M605) perbaiki masukan exec."): the
scripts that edit `.railway/railway.ts` find their line in the file as it is today, and an edit changes only its own
value.

- scripts/set_postgres_memory.py LINE: the Postgres memory limit. Its old pattern expected `containers: { memoryBytes: N }`
  and missed the line once `cpu: 1` stood beside it, so `--gb N` refused with "the Postgres memoryBytes line was not
  found" (M605).
(scripts/set_postgres_restart_times.py, which edited the restart cron's schedule, is gone with the scheduled restart,
EXEC-PG-EVICT; that schedule is one value checked by scripts/tests/test_restart_postgres.py.)
The real file is read, so a later change of its shape fails here, in CI, and not on the day the limit has to change.
No Railway, database or network call is made: the modules are imported for their patterns only.
"""
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts'))
sys.path.insert(0, str(ROOT / 'verification/terminal_api'))
import set_postgres_memory as spm  # noqa: E402

TEXT = (ROOT / '.railway/railway.ts').read_text()


def set_memory(text, target):
    """what set_postgres_memory.main writes for --gb target/1e9"""
    return spm.LINE.sub(lambda m: f'{m.group(1)}{target}{m.group(3)}', text, count=1)


def test_the_memory_line_is_found_in_railway_ts():
    found = spm.LINE.search(TEXT)
    assert found, 'set_postgres_memory.LINE does not find the Postgres memoryBytes line of .railway/railway.ts (ERRORS M605)'
    assert int(found.group(2)) >= 500_000_000


def test_a_memory_change_changes_only_memory_bytes():
    current = int(spm.LINE.search(TEXT).group(2))
    target = 4_000_000_000 if current != 4_000_000_000 else 3_000_000_000
    out = set_memory(TEXT, target)
    changed = [(a, b) for a, b in zip(TEXT.splitlines(), out.splitlines()) if a != b]
    assert len(out.splitlines()) == len(TEXT.splitlines()) and len(changed) == 1
    before, after = changed[0]
    assert after == before.replace(f'memoryBytes: {current}', f'memoryBytes: {target}')   # cpu and the rest kept


@pytest.mark.parametrize('line, want', [
    ('  Postgres.deploy = { limitOverride: { containers: { memoryBytes: 2000000000 } } };', 2000000000),       # before cpu
    ('  Postgres.deploy = { limitOverride: { containers: { cpu: 1, memoryBytes: 2000000000 } } };', 2000000000),
    ('  Postgres.deploy = { limitOverride: { containers: { memoryBytes: 4000000000, cpu: 2 } } };', 4000000000),
])
def test_the_memory_line_whatever_else_containers_holds(line, want):
    found = spm.LINE.search(line)
    assert found and int(found.group(2)) == want
    assert set_memory(line, 1_000_000_000) == line.replace(str(want), '1000000000')


def test_another_service_s_limit_is_never_taken():
    """the pattern is anchored on Postgres.deploy: another service's memoryBytes is not the database's limit"""
    other = '  edgeBff.deploy = { limitOverride: { containers: { cpu: 1, memoryBytes: 2000000000 } } };'
    assert not spm.LINE.search(other)


def declared_but_not_listed(text):
    """The resources `text` declares but leaves out of `resources`. A line comment is never a declaration: a service
    planned but not created is kept in the file as a commented block (EXEC-BROKER-PNL BP-SVC; ERRORS M811, the planned
    terminal-api-live read as declared turned CI red on main `34d9e667`)."""
    import re
    code = re.sub(r'^[ \t]*//.*$', '', text, flags=re.M)
    declared = re.findall(r'const (\w+) = (?:service|volume|database|bucket)\(', code)
    listed = {x.strip() for x in re.search(r'resources: \[([^\]]*)\]', code).group(1).split(',')}
    return [d for d in declared if d not in listed]


def test_every_declared_resource_is_in_the_resources_list():
    """ERRORS M752: `railway config plan` read a service or volume declared in the file but left out of `resources` as one
    to destroy (broker-pnl-worker and its cache volume on 2026-12-15), so `railway config apply` would have deleted it."""
    missing = declared_but_not_listed(TEXT)
    assert not missing, f'declared in .railway/railway.ts but not in its resources list (a config apply deletes them): {missing}'
    planned = '  // const planned = service("planned", {\n  //   env: {},\n  // });\n'
    made = '  const made = service("made", {\n  });\n'
    assert declared_but_not_listed(planned + made + '  resources: [made],\n') == []
    assert declared_but_not_listed(planned + made + '  resources: [],\n') == ['made']


def _services():
    """each GitHub-built service of .railway/railway.ts: its name, build root, Dockerfile path and watch patterns"""
    import re
    blocks = re.split(r'\n  const \w+ = service\(', TEXT)[1:]
    out = []
    for b in blocks:
        name = re.match(r'"([^"]+)"', b).group(1)
        root = re.search(r'github\([^)]*rootDirectory: "([^"]*)"', b)
        df = re.search(r'dockerfilePath: "([^"]+)"', b)
        wp = re.search(r'watchPatterns: \[([^\]]*)\]', b, re.S)
        if root and df and wp:
            out.append((name, root.group(1).strip('/'), df.group(1), re.findall(r'"([^"]+)"', wp.group(1))))
    return out


def _stopped(patterns):
    """A service switched off for good but kept (UD974): the one path it watches is a file nobody makes, `.../STOPPED-<why>`, so no push deploys it."""
    if len(patterns) != 1 or '/STOPPED-' not in patterns[0]:
        return False
    assert not (ROOT / patterns[0].lstrip('/')).exists(), f'{patterns[0]} exists: a push would deploy the stopped service'
    return True


def _copied(root, dockerfile):
    """the build-context paths a Dockerfile copies (COPY and ADD sources; a stage's own files, --from, are not the
    repository's), as repository paths"""
    import posixpath
    # Railway takes the Dockerfile path relative to the root directory or from the repository root ("/apps/x/Dockerfile",
    # as terminal-api-live's settings hold it): both are read
    path = (ROOT / root / dockerfile) if (ROOT / root / dockerfile).exists() else ROOT / dockerfile.lstrip('/')
    out = []
    for line in path.read_text().splitlines():
        words = line.split()
        if not words or words[0].upper() not in ('COPY', 'ADD') or any(w.startswith('--from') for w in words):
            continue
        srcs = [w for w in words[1:] if not w.startswith('--')][:-1]
        out += ['/' + posixpath.normpath(posixpath.join(root, x)).lstrip('./') if x != '.' else '/' + root for x in srcs]
    return out


def _watched(path, patterns):
    import fnmatch
    for w in patterns:
        if w.endswith('/**') and (path == w[:-3] or path.startswith(w[:-2])):
            return True
        if fnmatch.fnmatch(path, w):
            return True
    return False


def test_every_file_an_image_copies_is_watched():
    """ERRORS M756 (UD272, the user 2026-12-15 "both A"): a service deploys from main only when a file of its watch paths
    changes, so a file its Dockerfile copies but its watch paths leave out (screener-worker: apps/edge-bff/shared/
    broker-entries.ts and terminal/src/data/flowRegistry.json) changed alone would leave the service on the old file.
    Derived from each Dockerfile, so a COPY added later is held to it too."""
    found = _services()
    assert {n for n, *_ in found} >= {'screener-worker', 'edge-bff', 'market-ai-orc'}, found
    missing = {n: [c for c in _copied(r, d) if not _watched(c, w)] for n, r, d, w in found if not _stopped(w)}
    missing = {n: m for n, m in missing.items() if m}
    assert not missing, f'copied into the image but not in the service\'s watchPatterns (.railway/railway.ts): {missing}'


def test_the_watch_check_sees_a_missing_path():
    """the check above is not empty: a service's paths less those that hold one file it copies fail it, for every service that runs"""
    running = [(r, d, w) for _, r, d, w in _services() if not _stopped(w) and _copied(r, d)]
    assert running
    for r, d, w in running:
        one = _copied(r, d)[0]
        assert one in [c for c in _copied(r, d) if not _watched(c, [x for x in w if not _watched(one, [x])])]
