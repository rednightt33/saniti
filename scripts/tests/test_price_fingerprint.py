"""scripts/backfill_idx_price_ticker.py: the fingerprint that ties the write to the reviewed preflight (EXEC-NEW-LISTINGS)."""
import ast
import hashlib
import json
from datetime import date
from decimal import Decimal
from pathlib import Path

SOURCE = Path(__file__).resolve().parents[1] / 'backfill_idx_price_ticker.py'


def source_fingerprint():
    """The function alone: the script imports the price cron's websocket client, which this test does not need."""
    tree = ast.parse(SOURCE.read_text(encoding='utf-8'))
    node = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == 'source_fingerprint')
    space = {'hashlib': hashlib, 'json': json}
    exec(compile(ast.Module([node], []), str(SOURCE), 'exec'), space)
    return space['source_fingerprint']


def rows(volume='168826597.0', close='202', day=date(2020, 12, 2)):
    return [{'date': day, 'open': Decimal('200'), 'high': Decimal('206'), 'low': Decimal('199'), 'close': Decimal(close),
             'volume': None if volume is None else Decimal(volume), 'source_bar_time': '2020-12-02 02:00:00+00:00'}]


def test_a_fraction_of_a_share_is_the_same_answer():
    mark = source_fingerprint()
    assert mark(rows()) == mark(rows('168826597.89452836'))      # WSKT's two versions, 2026-12-27


def test_a_price_a_date_or_a_real_volume_is_not():
    mark = source_fingerprint()
    seen = {mark(rows()), mark(rows(close='202.0001')), mark(rows(day=date(2020, 12, 3))), mark(rows('168900000')), mark(rows(None)), mark([])}
    assert len(seen) == 6


def test_the_write_compares_the_same_fingerprint():
    text = SOURCE.read_text(encoding='utf-8')
    assert 'fingerprint=source_fingerprint(selected)' in text and "os.environ.get('EXPECTED_FINGERPRINT')!=fingerprint" in text
