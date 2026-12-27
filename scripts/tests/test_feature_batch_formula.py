"""EXEC-STOCKBIT-DAILY-SPEED UD588 (the user 2026-12-15: "Setuju UD269 sampai 272"; the condition "kita tidak mau
mengorbankan kualitas data karena kecepatan"): Feature 02 and 06 have two formula texts while both paths exist,
refresh_feature_02/06 (one ticker, unchanged) and feature_02_insert/feature_06_insert (many tickers, history statistics
only for written rows, migration 20261215_020). The equality gate proved them equal for the texts below
(verification/stockbit_daily_speed/gate/GATE.md). The user's rule of 2026-10-25 ("Jangan sampai data yang baru dihitung
dengan formula yang berbeda dengan data sebelumnya") then needs both to change together.

This test fails when the newest migration that defines one of the four functions differs from the text the gate proved:
change the other one in the same migration, run the gate's comparison again (gate/gate1.py) and record the new hashes
here with the gate's result. No database or network call is made.
"""
import hashlib
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MIGRATIONS = ROOT / 'database/migrations'

# normalised function bodies (comments and whitespace removed) the equality gate of 2026-12-15 proved equal
PROVEN = {
    'refresh_feature_02': '20261025_008_refresh_feature_02_incremental.sql',
    'refresh_feature_06': '20261022_005_rename_feature_05_06_and_date_index.sql',
    'feature_02_insert': '20261215_020_feature_02_06_batch.sql',
    'feature_06_insert': '20261215_020_feature_02_06_batch.sql',
    'refresh_feature_02_batch': '20261227_040_feature_02_06_batch_delete_by_date.sql',
    'refresh_feature_06_batch': '20261227_040_feature_02_06_batch_delete_by_date.sql',
}
HASHES = {
    'refresh_feature_02': '0148cf719039b749',
    'refresh_feature_06': '65064deff346250e',
    'feature_02_insert': '36ab0ef45a7f8cbd',
    'feature_06_insert': '016b042e38d5b387',
    'refresh_feature_02_batch': '3ea1cbafca3cc4da',
    'refresh_feature_06_batch': 'eca545b7c8360efb',
}
DEFINITION = r'CREATE (?:OR REPLACE )?FUNCTION public\.{name}\(.*?\bAS\s+(\$[a-z_]*\$)(.*?)\1'


def normalised(body: str) -> str:
    return re.sub(r'\s+', ' ', re.sub(r'--[^\n]*', '', body)).strip()


def newest(name: str):
    found = None
    for path in sorted(MIGRATIONS.glob('*.sql')):
        for m in re.finditer(DEFINITION.format(name=name), path.read_text(), re.S):
            found = (path.name, m.group(2))
    return found


def digest(body: str) -> str:
    return hashlib.sha256(normalised(body).encode()).hexdigest()[:16]


def test_the_proven_texts_are_the_newest():
    stale = []
    for name, migration in PROVEN.items():
        got = newest(name)
        assert got is not None, f'{name}: no migration defines it'
        where, body = got
        if where != migration or digest(body) != HASHES[name]:
            stale.append(f'{name}: newest definition {where} ({digest(body)}), proven {migration} ({HASHES[name]})')
    assert not stale, ('a Feature 02/06 formula changed without the equality gate (EXEC-STOCKBIT-DAILY-SPEED UD588): '
                       'change refresh_feature_0X and feature_0X_insert together in one new migration, run '
                       'verification/stockbit_daily_speed/gate/gate1.py against it, then record the new texts here:\n'
                       + '\n'.join(stale))


def test_the_batch_functions_keep_the_one_ticker_locks():
    """a batch and a one-ticker call of the same ticker must exclude each other (same advisory lock key)"""
    for single, batch, key in (('refresh_feature_02', 'refresh_feature_02_batch', 'Feature_02_Broker_Rolling:'),
                               ('refresh_feature_06', 'refresh_feature_06_batch', 'refresh_feature_06:')):
        assert f"hashtextextended('{key}' || p_ticker, 0)" in newest(single)[1]
        assert f"hashtextextended('{key}' || v_ticker, 0)" in newest(batch)[1]
