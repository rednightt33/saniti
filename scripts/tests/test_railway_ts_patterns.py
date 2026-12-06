"""ERRORS M605 (EXEC-PG-MEMORY-SCRIPT, UD144; the user 2026-12-06: "Temuan sampingan (M605) perbaiki masukan exec."): the
scripts that edit `.railway/railway.ts` find their line in the file as it is today, and an edit changes only its own
value.

- scripts/set_postgres_memory.py LINE: the Postgres memory limit. Its old pattern expected `containers: { memoryBytes: N }`
  and missed the line once `cpu: 1` stood beside it, so `--gb N` refused with "the Postgres memoryBytes line was not
  found" (M605).
- scripts/set_postgres_restart_times.py BLOCK: the cronSchedule of postgres-memory-cron.
The real file is read, so a later change of its shape fails here, in CI, and not on the day the limit has to change.
No Railway, database or network call is made: the modules are imported for their patterns only.
"""
import re
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts'))
sys.path.insert(0, str(ROOT / 'verification/terminal_api'))
import set_postgres_memory as spm  # noqa: E402
import set_postgres_restart_times as sprt  # noqa: E402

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


def test_the_restart_cron_block_is_found_in_railway_ts():
    found = sprt.BLOCK.search(TEXT)
    assert found, 'set_postgres_restart_times.BLOCK does not find the cronSchedule of postgres-memory-cron in .railway/railway.ts'
    assert re.fullmatch(r'[\d,*/ -]+', found.group(2)), found.group(2)
    # the block is the cron service's own: the match ends inside its service(...) call, before the next service starts
    assert 'service(' not in found.group(0)[len('const postgresMemoryCron = service('):]
